"""Kobo's inbound mail: forwards what reaches Kobo's address (hello@kobo.design) to the inbox that reads it.

SES stores the raw message in S3 (inbound/<message id>, deleted after 30 days) and calls this with the receipt. The From becomes
Kobo's own address, named after the sender ("Ana via Kobo"), so the forward passes SPF, DKIM and DMARC for Kobo's domain, and
Reply-To keeps the sender, so answering reaches them. A message with a virus is dropped; one SES thinks is spam is forwarded
with "[Spam?]" before its subject. boto3 and the email package come with the Lambda runtime: nothing to install."""
import os
from email import policy
from email.parser import BytesParser
from email.utils import formataddr, parseaddr

import boto3

s3 = boto3.client("s3")
ses = boto3.client("ses")

BUCKET = os.environ["MAIL_BUCKET"]
PREFIX = os.environ.get("MAIL_PREFIX", "inbound/")
FORWARD_TO = os.environ["FORWARD_TO"]
MAIL_FROM = os.environ["MAIL_FROM"]
MAX_BYTES = 10 * 1024 * 1024  # SES sends at most 10 MB a message (40 MB with v2); bigger ones are told where to look instead


def _set(msg, name, value):
    while name in msg:
        del msg[name]
    msg[name] = value


def _verdict(receipt, name):
    return (receipt.get(name) or {}).get("status", "")


def handler(event, context):
    forwarded = 0
    for rec in event.get("Records", []):
        ses_rec = rec.get("ses", {})
        mail, receipt = ses_rec.get("mail", {}), ses_rec.get("receipt", {})
        msg_id = mail.get("messageId")
        if not msg_id or _verdict(receipt, "virusVerdict") == "FAIL":
            continue
        raw = s3.get_object(Bucket=BUCKET, Key=PREFIX + msg_id)["Body"].read()
        msg = BytesParser(policy=policy.default).parsebytes(raw)

        name, addr = parseaddr(msg.get("From", ""))
        if addr.lower() == MAIL_FROM.lower():
            continue  # never forward Kobo's own address back to itself (a loop)

        for h in ("DKIM-Signature", "Return-Path", "Sender", "Message-ID", "Message-Id"):
            while h in msg:
                del msg[h]
        _set(msg, "From", formataddr((f"{name or addr or 'Someone'} via Kobo", MAIL_FROM)))
        if addr:
            _set(msg, "Reply-To", addr)
        if _verdict(receipt, "spamVerdict") == "FAIL":
            _set(msg, "Subject", "[Spam?] " + str(msg.get("Subject", "")))

        data = msg.as_bytes()
        if len(data) > MAX_BYTES:
            body = (f"A message from {addr or 'someone'} to Kobo was too big to forward ({len(data) // 1048576} MB).\n"
                    f"It's in the bucket {BUCKET}, at {PREFIX}{msg_id}, for 30 days.\n")
            ses.send_email(Source=MAIL_FROM, Destination={"ToAddresses": [FORWARD_TO]}, ReplyToAddresses=[addr] if addr else [],
                           Message={"Subject": {"Data": "Too big to forward: " + str(msg.get("Subject", ""))[:150]}, "Body": {"Text": {"Data": body}}})
        else:
            ses.send_raw_email(Source=MAIL_FROM, Destinations=[FORWARD_TO], RawMessage={"Data": data})
        forwarded += 1
    return {"forwarded": forwarded}
