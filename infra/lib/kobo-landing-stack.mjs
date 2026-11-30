/* Kobo's landing page (../../landing) at the main address, kobo.design, with www sent on to it.
   A stack of its own, apart from the app's, so that putting the page up never touches the app: one private S3 bucket,
   CloudFront in front of it, a free certificate and the DNS records. All pay per use; nothing runs or bills by the hour.
   It lives in us-east-1 whole, because CloudFront takes certificates only from there and one region keeps it one stack. */
import { Stack, Duration, RemovalPolicy, CfnOutput } from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as cf from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import * as logs from 'aws-cdk-lib/aws-logs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const LANDING = join(here, '..', '..', 'landing');

export class KoboLandingStack extends Stack {
  constructor(scope, id, props) {
    super(scope, id, props);
    const domain = props.domain, www = `www.${domain}`;
    const zone = route53.HostedZone.fromLookup(this, 'Zone', { domainName: domain });   // registering the domain made the zone

    const certificate = new acm.Certificate(this, 'Cert', {
      domainName: domain, subjectAlternativeNames: [www],
      validation: acm.CertificateValidation.fromDns(zone),                               // ACM keeps its records and renews by itself
    });

    const site = new s3.Bucket(this, 'Site', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL, enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY, autoDeleteObjects: true,                     // the page is in git; the bucket holds nothing else
    });

    // The bucket is private and has no "index document", so a small function at the edge does three things:
    // www goes to the main address, a folder's address (/es/) reads its index.html, and /es is sent to /es/.
    const addresses = new cf.Function(this, 'Addresses', {
      runtime: cf.FunctionRuntime.JS_2_0,
      comment: 'kobo.design: www to the main address, folders to their index.html',
      code: cf.FunctionCode.fromInline(`
function handler(event) {
  var r = event.request, uri = r.uri, host = r.headers.host ? r.headers.host.value : '';
  var go = function (to) { return { statusCode: 301, statusDescription: 'Moved Permanently', headers: { location: { value: to } } }; };
  if (host === '${www}') return go('https://${domain}' + uri);
  if (uri.charAt(uri.length - 1) === '/') { r.uri = uri + 'index.html'; return r; }
  if (uri.lastIndexOf('.') < uri.lastIndexOf('/')) return go(uri + '/');
  return r;
}`),
    });

    const cdn = new cf.Distribution(this, 'Cdn', {
      comment: `Kobo's landing page (${domain})`,
      domainNames: [domain, www], certificate,
      minimumProtocolVersion: cf.SecurityPolicyProtocol.TLS_V1_2_2021,
      httpVersion: cf.HttpVersion.HTTP2_AND_3,
      priceClass: cf.PriceClass.PRICE_CLASS_100,
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(site),
        viewerProtocolPolicy: cf.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cf.CachePolicy.CACHING_OPTIMIZED, compress: true,
        responseHeadersPolicy: cf.ResponseHeadersPolicy.SECURITY_HEADERS,
        functionAssociations: [{ function: addresses, eventType: cf.FunctionEventType.VIEWER_REQUEST }],
      },
      // A private bucket answers "403" for a page that isn't there: say 404, with the page's own "not here" page.
      errorResponses: [{ httpStatus: 403, responseHttpStatus: 404, responsePagePath: '/404.html', ttl: Duration.minutes(5) }],
    });

    for (const [key, name] of [['Apex', domain], ['Www', www]]) {
      const target = route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(cdn));
      new route53.ARecord(this, `${key}A`, { zone, recordName: name, target });
      new route53.AaaaRecord(this, `${key}Aaaa`, { zone, recordName: name, target });     // CloudFront answers on IPv6 too
    }

    // The files. Pages and text are checked again after five minutes, pictures after a day; a deploy clears CloudFront's copy.
    const logGroup = new logs.LogGroup(this, 'DeployLogs', { retention: logs.RetentionDays.ONE_WEEK, removalPolicy: RemovalPolicy.DESTROY });
    new s3deploy.BucketDeployment(this, 'DeployPictures', {
      destinationBucket: site, destinationKeyPrefix: 'img', logGroup,
      sources: [s3deploy.Source.asset(join(LANDING, 'img'))],
      cacheControl: [s3deploy.CacheControl.fromString('public, max-age=86400')],
    });
    new s3deploy.BucketDeployment(this, 'DeployPages', {
      destinationBucket: site, logGroup,
      sources: [s3deploy.Source.asset(LANDING, { exclude: ['img', 'img/**'] })],
      exclude: ['img/*'],                                                                // the pictures are the other deployment's
      cacheControl: [s3deploy.CacheControl.fromString('public, max-age=300')],
      distribution: cdn, distributionPaths: ['/*'],
    });

    new CfnOutput(this, 'SiteUrl', { value: `https://${domain}/` });
    new CfnOutput(this, 'CloudFrontAddress', { value: `https://${cdn.distributionDomainName}/` });
  }
}
