import json

import boto3
import pytest
from moto import mock_aws

from handlers.world import World
from tests.helpers import FakeTelegram, live_payload

REGION = "ap-south-1"


@pytest.fixture
def world(monkeypatch):
    for name in ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN"):
        monkeypatch.setenv(name, "testing")
    monkeypatch.setenv("AWS_DEFAULT_REGION", REGION)
    monkeypatch.delenv("AWS_PROFILE", raising=False)
    with mock_aws():
        table = boto3.resource("dynamodb", region_name=REGION).create_table(
            TableName="pehra",
            KeySchema=[{"AttributeName": "pk", "KeyType": "HASH"},
                       {"AttributeName": "sk", "KeyType": "RANGE"}],
            AttributeDefinitions=[{"AttributeName": n, "AttributeType": "S"}
                                  for n in ("pk", "sk", "gsi1pk", "gsi1sk")],
            GlobalSecondaryIndexes=[{
                "IndexName": "gsi1",
                "KeySchema": [{"AttributeName": "gsi1pk", "KeyType": "HASH"},
                              {"AttributeName": "gsi1sk", "KeyType": "RANGE"}],
                "Projection": {"ProjectionType": "ALL"}}],
            BillingMode="PAY_PER_REQUEST")
        s3 = boto3.client("s3", region_name=REGION)
        s3.create_bucket(Bucket="pehra-test",
                         CreateBucketConfiguration={"LocationConstraint": REGION})
        sfn = boto3.client("stepfunctions", region_name=REGION)
        machine = sfn.create_state_machine(
            name="NightWatch", roleArn="arn:aws:iam::123456789012:role/night-watch",
            definition=json.dumps({"StartAt": "Hold", "States": {
                "Hold": {"Type": "Wait", "Seconds": 3600, "End": True}}}))
        yield World(
            table=table, s3=s3, bucket="pehra-test", sfn=sfn,
            machine_arn=machine["stateMachineArn"],
            polly=boto3.client("polly", region_name=REGION),
            fetch=lambda url: live_payload(), telegram=FakeTelegram(),
            helper_key="helper-key-for-tests", webhook_secret="hook-secret-for-tests",
            site_url="https://pehra.example", bot_name="PehraTestBot")
