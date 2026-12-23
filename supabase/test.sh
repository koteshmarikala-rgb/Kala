#!/bin/sh
# Tests the privacy rules against the local Supabase started with `npx supabase start`.
set -e
keys=$(npx supabase status -o env)
get() { echo "$keys" | sed -n "s/^$1=\"\{0,1\}\([^\"]*\)\"\{0,1\}$/\1/p"; }
SUPABASE_TEST_URL=$(get API_URL) SUPABASE_TEST_KEY=$(get PUBLISHABLE_KEY) SUPABASE_TEST_SECRET=$(get SECRET_KEY) npx vitest run packages/api-client/src/supabase
