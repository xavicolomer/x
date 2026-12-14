/* Kobo on AWS, sized for proofs of concept: everything is pay per use, nothing runs or bills by the hour.
   CloudFront serves the app (S3), uploaded pictures and models (/_blob/*, S3) and the API (/api/*, HTTP API + Lambda),
   all from one address, so the browser needs no CORS for the API. DynamoDB is on-demand. Cognito Lite handles sign-in.
   The site can also have its own address (props.domain in the Route 53 zone props.zone, with props.certificate from
   kobo-cert-stack.mjs). */
import { Stack, Duration, RemovalPolicy, CfnOutput, Fn } from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as cf from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as apigw from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpJwtAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as budgets from 'aws-cdk-lib/aws-budgets';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as ses from 'aws-cdk-lib/aws-ses';
import * as sesActions from 'aws-cdk-lib/aws-ses-actions';
import * as events from 'aws-cdk-lib/aws-events';
import * as eventTargets from 'aws-cdk-lib/aws-events-targets';
import { AwsCustomResource, AwsCustomResourcePolicy, PhysicalResourceId } from 'aws-cdk-lib/custom-resources';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { ROUTES } from '../lambda/api.mjs';
import { BUILTIN_SHOPS } from '../lambda/catalogue.mjs';
import { TITAN, SEARCH_DIMS } from '../lambda/search.mjs';

const here = dirname(fileURLToPath(import.meta.url));

export class KoboStack extends Stack {
  constructor(scope, id, props) {
    super(scope, id, props);
    const ctx = (k, d) => this.node.tryGetContext(k) ?? d;
    // PoC default: `cdk destroy` removes everything, data included. keepData=true (set in cdk.json for the live app) keeps the
    // table, the user pool and the uploads, guards the table and the pool against deletion, and backs them up: the table's
    // point-in-time recovery (any second of the last 35 days, billed per GB) and old versions of uploads for 30 days.
    const keep = String(ctx('keepData', 'false')) === 'true';
    const removal = keep ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY;

    // ----- data: one on-demand table -----
    const table = new dynamodb.Table(this, 'Table', {
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,      // no provisioned capacity: pay per read and write
      timeToLiveAttribute: 'expiresAt',                         // invites and old versions delete themselves, free of charge
      removalPolicy: removal,
      deletionProtection: keep,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: keep },
    });
    table.addGlobalSecondaryIndex({
      indexName: 'GSI1',
      partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
    });

    // ----- files: the app, and uploaded pictures and 3D models -----
    const bucketProps = { blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL, enforceSSL: true, removalPolicy: removal, autoDeleteObjects: !keep };
    const site = new s3.Bucket(this, 'Site', { ...bucketProps, removalPolicy: RemovalPolicy.DESTROY, autoDeleteObjects: true });
    const uploads = new s3.Bucket(this, 'Uploads', {
      ...bucketProps,
      // the browser posts files straight here with a short-lived signed policy from the API
      cors: [{ allowedMethods: [s3.HttpMethods.POST], allowedOrigins: ['*'], allowedHeaders: ['*'], maxAge: 3000 }],
      versioned: keep,                                          // a replaced or deleted file can be got back for 30 days
      lifecycleRules: [{ abortIncompleteMultipartUploadAfter: Duration.days(1), ...(keep ? { noncurrentVersionExpiration: Duration.days(30) } : {}) },
        // a piece's picture waits in _pending/ for its check (lambda/pictures.mjs), and the API moves or deletes it within seconds:
        // anything left there (an upload never checked) goes after a day, old versions too, a refused picture's included
        { prefix: '_pending/', expiration: Duration.days(1), ...(keep ? { noncurrentVersionExpiration: Duration.days(1) } : {}) }],
    });

    // ----- API: one small ARM Lambda behind an HTTP API (the cheaper API Gateway type) -----
    const fn = new NodejsFunction(this, 'ApiFn', {
      entry: join(here, '..', 'lambda', 'api.mjs'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      // 29 s: Describe it waits up to 25 s for DeepSeek (lambda/design.mjs); the HTTP API gives up at 30 s, CloudFront too
      timeout: Duration.seconds(29),
      environment: { TABLE: table.tableName, BUCKET: uploads.bucketName },
      // bundle the SDK too: no surprises from the runtime's copy. SES's, SSM's, Rekognition's and Lambda's clients are the exceptions:
      // only emails use the first (api.mjs, sendMail), only Describe it's key the second (api.mjs, ssmKey), only a piece's pictures the
      // third (api.mjs, moderate), only a saved shop the fourth (api.mjs, reindex: the search index's run)
      bundling: { minify: true, target: 'node22', sourceMap: false, externalModules: ['@aws-sdk/client-sesv2', '@aws-sdk/client-ssm', '@aws-sdk/client-rekognition', '@aws-sdk/client-lambda'] },
      logGroup: new logs.LogGroup(this, 'ApiLogs', { retention: logs.RetentionDays.ONE_WEEK, removalPolicy: RemovalPolicy.DESTROY }),
    });
    table.grantReadWriteData(fn);
    uploads.grantPut(fn);
    // a piece's pictures (lambda/pictures.mjs): Rekognition reads one where it waits with the Lambda's permissions, the API copies it
    // to _blob/ when it passes and deletes it either way, and deletes a picture its maker removes. Pay per picture checked.
    uploads.grantRead(fn, '_pending/*');
    uploads.grantDelete(fn, '_pending/*');
    uploads.grantDelete(fn, '_blob/*');
    fn.addToRolePolicy(new iam.PolicyStatement({ actions: ['rekognition:DetectModerationLabels', 'rekognition:DetectFaces'], resources: ['*'] }));
    // Describe it (optional, `design` in cdk.json): the API asks DeepSeek's own API, with a key the owner keeps in Parameter Store as a
    // SecureString (never in the code or the template; infra/README.md, "Describe it"). Off, the route answers that it's off.
    if (String(ctx('design', 'false')) === 'true') {
      const keyParam = '/kobo/deepseek-key';
      fn.addEnvironment('DESIGN_KEY_PARAM', keyParam);
      fn.addEnvironment('DESIGN_MODEL', String(ctx('deepseekModel', 'deepseek-flash')));
      fn.addToRolePolicy(new iam.PolicyStatement({ actions: ['ssm:GetParameter'],
        resources: [`arn:aws:ssm:${this.region}:${this.account}:parameter${keyParam}`] }));
      // a SecureString with AWS's own key: decrypting it is allowed only through Parameter Store
      fn.addToRolePolicy(new iam.PolicyStatement({ actions: ['kms:Decrypt'], resources: ['*'],
        conditions: { StringEquals: { 'kms:ViaService': `ssm.${this.region}.amazonaws.com` } } }));
    }

    // ----- search by meaning (optional, `search` in cdk.json; lambda/search.mjs): Amazon's embeddings model on Bedrock in this region,
    // paid per word embedded, and two small Lambdas: SearchFn answers GET /api/search, IndexFn keeps the index (the uploads bucket's
    // private search/) up to date. Off, the app searches by keywords only, as it does offline. infra/README.md, "Search". -----
    const searchOn = String(ctx('search', 'false')) === 'true';
    let searchFn = null;
    if (searchOn) {
      const model = String(ctx('searchModel', TITAN)), dims = Number(ctx('searchDims', SEARCH_DIMS));
      const searchProps = (name, handler, more) => ({ entry: join(here, '..', 'lambda', 'search.mjs'), handler,
        runtime: lambda.Runtime.NODEJS_22_X, architecture: lambda.Architecture.ARM_64,
        environment: { TABLE: table.tableName, BUCKET: uploads.bucketName, SEARCH_MODEL: model, SEARCH_DIMS: String(dims) },
        bundling: { minify: true, target: 'node22', sourceMap: false, externalModules: [] },     // the SDK bundled, as ApiFn's is
        logGroup: new logs.LogGroup(this, `${name}Logs`, { retention: logs.RetentionDays.ONE_WEEK, removalPolicy: RemovalPolicy.DESTROY }), ...more });
      // a search holds the index in memory (about 3.5 MB at 512 numbers a product) and weighs every product; memory buys CPU too
      searchFn = new NodejsFunction(this, 'SearchFn', searchProps('Search', 'handler', { memorySize: 512, timeout: Duration.seconds(10) }));
      // the index run: one at a time (more runs queue), patient with the model's throttling
      const indexFn = new NodejsFunction(this, 'IndexFn', searchProps('Index', 'indexHandler', { memorySize: 512, timeout: Duration.minutes(10), reservedConcurrentExecutions: 1 }));
      const invokeModel = new iam.PolicyStatement({ actions: ['bedrock:InvokeModel'], resources: [`arn:aws:bedrock:${this.region}::foundation-model/${model}`] });
      searchFn.addToRolePolicy(invokeModel);
      indexFn.addToRolePolicy(invokeModel);
      searchFn.addToRolePolicy(new iam.PolicyStatement({ actions: ['s3:GetObject'], resources: [uploads.arnForObjects('search/*')] }));
      indexFn.addToRolePolicy(new iam.PolicyStatement({ actions: ['s3:GetObject', 's3:PutObject', 's3:DeleteObject'], resources: [uploads.arnForObjects('search/*')] }));
      indexFn.addToRolePolicy(new iam.PolicyStatement({ actions: ['s3:ListBucket'], resources: [uploads.bucketArn], conditions: { StringLike: { 's3:prefix': ['search/*'] } } }));
      // the words' numbers (QVEC#) and nothing else of the table's; the index run reads the shops as GET /api/shops does
      searchFn.addToRolePolicy(new iam.PolicyStatement({ actions: ['dynamodb:GetItem', 'dynamodb:PutItem'], resources: [table.tableArn],
        conditions: { 'ForAllValues:StringLike': { 'dynamodb:LeadingKeys': ['QVEC#*'] } } }));
      indexFn.addToRolePolicy(new iam.PolicyStatement({ actions: ['dynamodb:Query'], resources: [`${table.tableArn}/index/GSI1`] }));
      // the index runs after a shop is saved (api.mjs, reindex), once a day, and on a deploy that changes what it's made from: the
      // built-in catalogues, the code that reads them and turns them into text, the model or its size (the fingerprint)
      indexFn.grantInvoke(fn);
      fn.addEnvironment('INDEX_FN', indexFn.functionName);
      new events.Rule(this, 'SearchDaily', { description: 'Kobo search: the index catches up once a day', schedule: events.Schedule.rate(Duration.days(1)),
        targets: [new eventTargets.LambdaFunction(indexFn, { retryAttempts: 2 })] });
      const fingerprint = createHash('sha256').update([model, dims, ...BUILTIN_SHOPS.map(s => `${s.id}\n${s.doc}`),
        ...['search.mjs', 'catalogue.mjs'].map(f => readFileSync(join(here, '..', 'lambda', f), 'utf8').replace(/\r\n/g, '\n'))].join('\n')).digest('hex').slice(0, 16);
      const runIndex = { service: 'Lambda', action: 'invoke', physicalResourceId: PhysicalResourceId.of('kobo-search-index'),
        parameters: { FunctionName: indexFn.functionName, InvocationType: 'Event', Payload: JSON.stringify({ source: 'deploy', fingerprint }) } };
      new AwsCustomResource(this, 'SearchIndexOnDeploy', { onCreate: runIndex, onUpdate: runIndex, installLatestAwsSdk: false,
        policy: AwsCustomResourcePolicy.fromStatements([new iam.PolicyStatement({ actions: ['lambda:InvokeFunction'], resources: [indexFn.functionArn] })]),
        logGroup: new logs.LogGroup(this, 'SearchIndexOnDeployLogs', { retention: logs.RetentionDays.ONE_WEEK, removalPolicy: RemovalPolicy.DESTROY }) });
    }

    const api = new apigw.HttpApi(this, 'Api', { createDefaultStage: false });
    const stage = new apigw.HttpStage(this, 'Stage', { httpApi: api, stageName: '$default', autoDeploy: true,
      throttle: { rateLimit: Number(ctx('rateLimit', 10)), burstLimit: Number(ctx('burstLimit', 20)) } });   // caps runaway costs

    // ----- delivery: CloudFront in front of everything (cheapest price class: Europe and North America) -----
    // With its own address (props.domain, e.g. app.kobo.design), CloudFront also answers there. CloudFront's own address keeps
    // working, sign-in included; browsers keep sign-ins and saved data per address, so the two don't share them.
    const siteDomain = props.domain || '';
    const apiDomain = Fn.select(2, Fn.split('/', api.apiEndpoint));
    const toApi = { origin: new origins.HttpOrigin(apiDomain), viewerProtocolPolicy: cf.ViewerProtocolPolicy.REDIRECT_TO_HTTPS };
    const dist = new cf.Distribution(this, 'Cdn', {
      ...(siteDomain ? { domainNames: [siteDomain], certificate: props.certificate } : {}),
      priceClass: cf.PriceClass.PRICE_CLASS_100,
      defaultRootObject: 'index.html',
      httpVersion: cf.HttpVersion.HTTP2_AND_3,
      defaultBehavior: { origin: origins.S3BucketOrigin.withOriginAccessControl(site), viewerProtocolPolicy: cf.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cf.CachePolicy.CACHING_OPTIMIZED, compress: true },
      additionalBehaviors: {
        '/_blob/*': { origin: origins.S3BucketOrigin.withOriginAccessControl(uploads), viewerProtocolPolicy: cf.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: cf.CachePolicy.CACHING_OPTIMIZED },          // uploads never change: their names are random ids
        // search (before /api/*, which it would otherwise match): the same words from anyone answered here for 10 minutes, keyed on the
        // words alone, with no cookies or headers, so nothing of who asked reaches the function or the key
        ...(searchOn ? { '/api/search': { ...toApi, allowedMethods: cf.AllowedMethods.ALLOW_GET_HEAD, compress: true,
          cachePolicy: new cf.CachePolicy(this, 'SearchCache', { comment: 'Kobo search: the same words, 10 minutes',
            queryStringBehavior: cf.CacheQueryStringBehavior.allowList('q'), headerBehavior: cf.CacheHeaderBehavior.none(), cookieBehavior: cf.CacheCookieBehavior.none(),
            minTtl: Duration.seconds(0), defaultTtl: Duration.minutes(10), maxTtl: Duration.minutes(10), enableAcceptEncodingGzip: true, enableAcceptEncodingBrotli: true }) } } : {}),
        '/api/*': { ...toApi, allowedMethods: cf.AllowedMethods.ALLOW_ALL, cachePolicy: cf.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cf.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER },
      },
    });
    const cdnUrl = `https://${dist.distributionDomainName}`;
    const siteUrl = siteDomain ? `https://${siteDomain}` : cdnUrl;
    const zoneName = props.zone || siteDomain;
    const zone = siteDomain ? route53.HostedZone.fromLookup(this, 'Zone', { domainName: zoneName }) : null;
    if (zone) {                   // the address in DNS, pointing at CloudFront, in the zone registering the domain made
      const target = route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(dist));
      new route53.ARecord(this, 'SiteA', { zone, recordName: siteDomain, target });
      new route53.AaaaRecord(this, 'SiteAaaa', { zone, recordName: siteDomain, target });   // CloudFront answers on IPv6 too
    }

    // ----- sign-in: Cognito Lite (free allowance of monthly users), its hosted sign-in page, code flow with PKCE -----
    const pool = new cognito.UserPool(this, 'Users', {
      featurePlan: cognito.FeaturePlan.LITE,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      standardAttributes: { fullname: { required: false, mutable: true } },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: removal,
      deletionProtection: keep,
    });
    const domain = pool.addDomain('Login', { cognitoDomain: { domainPrefix: ctx('authDomainPrefix', `kobo-${this.account}`) } });
    const devOrigins = String(ctx('devOrigins', '')).split(',').filter(Boolean);       // e.g. -c devOrigins=http://localhost:8080
    const appUrls = [...new Set([siteUrl, cdnUrl, ...devOrigins])].map(o => `${o}/`);  // sign-in sends people back where they were
    // Google sign-in (googleSignIn in cdk.json): the Google provider is added by hand in the Cognito console, so its secret
    // stays out of the code and the templates (infra/README.md, "Google sign-in"). The client only lists it, and Cognito's
    // sign-in page then offers Google next to the email form. Listing it here matters: a client updated without it drops it.
    const google = String(ctx('googleSignIn', 'false')) === 'true';
    const client = pool.addClient('Web', {
      generateSecret: false,
      preventUserExistenceErrors: true,
      authFlows: { userSrp: true },
      oAuth: { flows: { authorizationCodeGrant: true }, scopes: [cognito.OAuthScope.OPENID, cognito.OAuthScope.EMAIL, cognito.OAuthScope.PROFILE],
        callbackUrls: appUrls, logoutUrls: appUrls },
      supportedIdentityProviders: [cognito.UserPoolClientIdentityProvider.COGNITO, ...(google ? [cognito.UserPoolClientIdentityProvider.GOOGLE] : [])],
      idTokenValidity: Duration.hours(1), accessTokenValidity: Duration.hours(1), refreshTokenValidity: Duration.days(30),
    });
    new cognito.CfnUserPoolGroup(this, 'Admins', { userPoolId: pool.userPoolId, groupName: 'admins', description: 'Can take any home out of Explore' });
    new cognito.CfnUserPoolGroup(this, 'Vendors', { userPoolId: pool.userPoolId, groupName: 'vendors', description: 'Can list products and sell pieces (a paid account)' });

    // ----- routes: public reads, signed-in writes -----
    // one permission for API Gateway to call the Lambda from any of its routes: one per route (the default) passed Lambda's 20 KB
    // policy limit at about 50 routes
    const integration = new HttpLambdaIntegration('ApiIntegration', fn, { scopePermissionToRoute: false });
    const authorizer = new HttpJwtAuthorizer('Jwt', `https://cognito-idp.${this.region}.amazonaws.com/${pool.userPoolId}`, { jwtAudience: [client.userPoolClientId] });
    // the API's own list (lambda/api.mjs, ROUTES), so the two can't drift apart; signed-in ones go through Cognito. A route another
    // function answers (its fourth field) is added only when that function is on.
    const others = { search: searchFn && new HttpLambdaIntegration('SearchIntegration', searchFn) };
    for (const [method, path, auth, other] of ROUTES) {
      if (other && !others[other]) continue;
      const routes = api.addRoutes({ path, methods: [apigw.HttpMethod[method]], integration: other ? others[other] : integration, ...(auth ? { authorizer } : {}) });
      if (other === 'search') {
        // its own rate, so typing in a search box can't use up the rest of the API's (saves'); the stage needs the route first
        stage.node.defaultChild.addPropertyOverride('RouteSettings', { [`${method} ${path}`]: {
          ThrottlingRateLimit: Number(ctx('searchRate', 10)), ThrottlingBurstLimit: Number(ctx('searchBurst', 20)) } });
        stage.node.addDependency(...routes);
      }
    }

    // ----- email (optional): `email` in cdk.json, an address at the zone, is Kobo's own. The API sends from it through SES (makers
    // hear about their applications, admins about makers waiting), and with `emailForward`, passed at deploy like budgetEmail so it
    // stays out of the repository, mail sent to it reaches that inbox. Pay per email, nothing monthly. infra/README.md, "Email". -----
    const email = String(ctx('email', '')), forwardTo = String(ctx('emailForward', ''));
    if (email && !(zone && /^[a-z0-9._+-]+@/i.test(email) && email.toLowerCase().endsWith('@' + zoneName))) throw new Error(`email "${email}" must be an address at ${zoneName || 'the site’s own domain (set domain first)'}`);
    if (forwardTo && !(email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(forwardTo))) throw new Error('emailForward needs email set, and an address to forward to');
    const sesIdentities = `arn:aws:ses:${this.region}:${this.account}:identity/*`;
    if (email) {
      // the domain, proved with DKIM (three CNAME records) and with its own MAIL FROM (mail.<zone>: an MX and an SPF record), all
      // written into the zone by CDK; DMARC asks receivers only to report, never to reject (p=none), which suits a new sender
      new ses.EmailIdentity(this, 'MailDomain', { identity: ses.Identity.publicHostedZone(zone), mailFromDomain: `mail.${zoneName}` });
      new route53.TxtRecord(this, 'Dmarc', { zone, recordName: `_dmarc.${zoneName}`, values: ['v=DMARC1; p=none'] });
      fn.addEnvironment('MAIL_FROM', `Kobo <${email}>`);
      fn.addEnvironment('ADMIN_EMAIL', email);              // admins are told at Kobo's own address, which forwards to them
      fn.addEnvironment('SITE_URL', siteUrl);
      fn.addToRolePolicy(new iam.PolicyStatement({ actions: ['ses:SendEmail'], resources: [sesIdentities] }));
    }
    if (forwardTo) {
      // what arrives: SES keeps it in a private bucket for 30 days and calls a small Python Lambda, which forwards it
      const mailBox = new s3.Bucket(this, 'Mail', { ...bucketProps, removalPolicy: RemovalPolicy.DESTROY, autoDeleteObjects: true,
        lifecycleRules: [{ prefix: 'inbound/', expiration: Duration.days(30) }] });
      const forward = new lambda.Function(this, 'MailForwardFn', {
        runtime: lambda.Runtime.PYTHON_3_12, architecture: lambda.Architecture.ARM_64, handler: 'index.handler', memorySize: 256, timeout: Duration.seconds(30),
        code: lambda.Code.fromAsset(join(here, '..', 'lambda', 'mail-forward')),
        environment: { MAIL_BUCKET: mailBox.bucketName, MAIL_PREFIX: 'inbound/', FORWARD_TO: forwardTo, MAIL_FROM: email },
        logGroup: new logs.LogGroup(this, 'MailForwardLogs', { retention: logs.RetentionDays.ONE_WEEK, removalPolicy: RemovalPolicy.DESTROY }),
      });
      mailBox.grantRead(forward, 'inbound/*');
      forward.addToRolePolicy(new iam.PolicyStatement({ actions: ['ses:SendRawEmail', 'ses:SendEmail'], resources: [sesIdentities] }));
      // While SES is in its sandbox it sends only to addresses it has verified: AWS emails this one a link to click, once.
      new ses.EmailIdentity(this, 'MailForwardTo', { identity: ses.Identity.email(forwardTo) });
      const rules = new ses.ReceiptRuleSet(this, 'MailRules', { receiptRuleSetName: 'kobo-inbound' });
      rules.addRule('Forward', { recipients: [email], scanEnabled: true, actions: [
        new sesActions.S3({ bucket: mailBox, objectKeyPrefix: 'inbound/' }),
        new sesActions.Lambda({ function: forward, invocationType: sesActions.LambdaInvocationType.EVENT })] });
      // A region has one active rule set, and CloudFormation can't make one active, so a small custom resource does. None was active
      // in eu-west-1 when this was written; activating Kobo's turns off any other there. Removing the stack turns Kobo's off.
      const setActive = (RuleSetName) => ({ service: 'SES', action: 'setActiveReceiptRuleSet', parameters: RuleSetName ? { RuleSetName } : {}, physicalResourceId: PhysicalResourceId.of('kobo-inbound-active') });
      new AwsCustomResource(this, 'MailRulesActive', {
        onCreate: setActive(rules.receiptRuleSetName), onUpdate: setActive(rules.receiptRuleSetName), onDelete: setActive(null),
        policy: AwsCustomResourcePolicy.fromSdkCalls({ resources: AwsCustomResourcePolicy.ANY_RESOURCE }), installLatestAwsSdk: false,
        logGroup: new logs.LogGroup(this, 'MailRulesActiveLogs', { retention: logs.RetentionDays.ONE_WEEK, removalPolicy: RemovalPolicy.DESTROY }),
      }).node.addDependency(rules);
      new route53.MxRecord(this, 'MailMx', { zone, recordName: zoneName, values: [{ priority: 10, hostName: `inbound-smtp.${this.region}.amazonaws.com` }] });
    }

    // ----- the app itself, plus the config it reads to find the API and sign-in -----
    // Browsers ask again every time they load it (max-age=0, must-revalidate) and get a short "not modified" while it hasn't changed,
    // so a reload after a deploy always brings the new version. Without a header they could keep using an old copy for a while.
    // CloudFront keeps its own copy for a day (s-maxage), as before, and a deploy clears it.
    // The parts of the app it fetches only when they're used (build.mjs: assets/, e.g. the shop list's PDF maker) are uploaded first,
    // by a deployment of their own: their names change with their content, so browsers keep them a year, and old ones are never
    // deleted (no prune), so a tab still running an older page can still fetch the ones it knows.
    const webDir = join(here, '..', '..', 'dist', 'web');
    const assets = new s3deploy.BucketDeployment(this, 'DeployAssets', {
      destinationBucket: site, destinationKeyPrefix: 'assets', prune: false,
      sources: [s3deploy.Source.asset(join(webDir, 'assets'))],
      cacheControl: [s3deploy.CacheControl.fromString('public, max-age=31536000, immutable')],
    });
    const siteDeploy = new s3deploy.BucketDeployment(this, 'DeploySite', {
      cacheControl: [s3deploy.CacheControl.fromString('public, max-age=0, must-revalidate, s-maxage=86400')],
      destinationBucket: site,
      exclude: ['assets/*'],                                 // the other deployment's: never deleted from here
      sources: [s3deploy.Source.asset(webDir, { exclude: ['assets', 'assets/**'] }),
        s3deploy.Source.jsonData('config.json', { apiBase: '/api', region: this.region, userPoolId: pool.userPoolId, clientId: client.userPoolClientId, authDomain: domain.baseUrl(),
          // Google Analytics 4's measurement id (gaId in cdk.json): the app asks before loading it, and without one it never does
          ...(/^G-[A-Z0-9]{4,16}$/.test(String(ctx('gaId', ''))) ? { gaId: String(ctx('gaId', '')) } : {}),
          ...(email ? { contact: email } : {}),                                       // Kobo's address, where the app says to write
          ...(String(ctx('design', 'false')) === 'true' ? { design: true } : {}),     // Describe it is on: the app shows it
          ...(searchOn ? { search: true } : {}) })],                                  // search by meaning is on: the app asks GET /api/search too
      distribution: dist, distributionPaths: ['/*'],
    });
    siteDeploy.node.addDependency(assets);                   // the new page only once the files it fetches are there

    // ----- optional: an email when spending passes a small monthly amount (budgets themselves are free) -----
    const budgetEmail = ctx('budgetEmail', '');
    if (budgetEmail) new budgets.CfnBudget(this, 'Budget', {
      budget: { budgetName: 'kobo-poc', budgetType: 'COST', timeUnit: 'MONTHLY', budgetLimit: { amount: Number(ctx('budgetUsd', 5)), unit: 'USD' } },
      notificationsWithSubscribers: [50, 100].map(threshold => ({
        notification: { notificationType: 'ACTUAL', comparisonOperator: 'GREATER_THAN', threshold, thresholdType: 'PERCENTAGE' },
        subscribers: [{ subscriptionType: 'EMAIL', address: budgetEmail }] })),
    });

    new CfnOutput(this, 'SiteUrl', { value: siteUrl, description: 'Open Kobo here' });
    if (siteDomain) new CfnOutput(this, 'CdnUrl', { value: cdnUrl, description: "CloudFront's own address, which keeps working" });
    new CfnOutput(this, 'UserPoolId', { value: pool.userPoolId, description: 'Add yourself to its "admins" group to moderate Explore' });
    new CfnOutput(this, 'SignInUrl', { value: domain.baseUrl() });
    if (email) new CfnOutput(this, 'MailAddress', { value: email, description: forwardTo ? 'Kobo’s address: sends, and forwards what arrives' : 'Kobo’s address: sends only (no emailForward)' });
  }
}
