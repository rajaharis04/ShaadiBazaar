#!/usr/bin/env bash
set -euo pipefail

bucket_name="${1:?Usage: ./bootstrap-state.sh <globally-unique-bucket-name> [region]}"
region="${2:-ap-south-1}"

if aws s3api head-bucket --bucket "$bucket_name" >/dev/null 2>&1; then
  echo "Bucket already exists or is not available: $bucket_name" >&2
  exit 1
fi

aws s3api create-bucket \
  --bucket "$bucket_name" \
  --region "$region" \
  --create-bucket-configuration "LocationConstraint=$region"
aws s3api put-public-access-block \
  --bucket "$bucket_name" \
  --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-versioning \
  --bucket "$bucket_name" \
  --versioning-configuration Status=Enabled
aws s3api put-bucket-encryption \
  --bucket "$bucket_name" \
  --server-side-encryption-configuration \
  '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'

printf 'Terraform state bucket ready: %s (%s)\n' "$bucket_name" "$region"
