// Stub env so modules that read process.env at import time get consistent values.
process.env.NODE_ENV = 'test';
process.env.AWS_REGION = 'us-east-1';
process.env.AWS_ACCESS_KEY_ID = 'test';
process.env.AWS_SECRET_ACCESS_KEY = 'test';
process.env.COGNITO_USER_POOL_ID = 'us-east-1_test';
process.env.COGNITO_CLIENT_ID = 'test-client';
process.env.PROFILES_TABLE = 'puresubs-profiles';
process.env.DOWNLOADS_TABLE = 'puresubs-downloads';
process.env.OPENSUBTITLES_API_KEY = 'os-key';
process.env.REVENUECAT_WEBHOOK_AUTH = 'Bearer hook-secret';
delete process.env.OPENSUBTITLES_USERNAME;
delete process.env.OPENSUBTITLES_PASSWORD;
delete process.env.REVENUECAT_SECRET_KEY;
