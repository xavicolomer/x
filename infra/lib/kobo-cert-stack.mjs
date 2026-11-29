/* The certificate for Kobo's own address (`domain` in cdk.json, see bin/kobo.mjs). CloudFront takes certificates only
   from us-east-1, so this small stack lives there whatever region the rest uses, and the main stack reads the certificate
   from its output. ACM proves the address with a record in its Route 53 zone (`zone`; registering the domain made the
   zone), keeps the record, and renews the certificate by itself. Public certificates are free. */
import { Stack } from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as route53 from 'aws-cdk-lib/aws-route53';

export class KoboCertStack extends Stack {
  constructor(scope, id, props) {
    super(scope, id, props);
    this.certificate = new acm.Certificate(this, 'Cert', {
      domainName: props.domain,
      validation: acm.CertificateValidation.fromDns(route53.HostedZone.fromLookup(this, 'Zone', { domainName: props.zone })),
    });
  }
}
