// app.json holds the settings. Each GitHub build gets a higher number here, so that Android accepts it over the one before.
module.exports = ({ config }) => ({ ...config, android: { ...config.android, versionCode: Number(process.env.EXPO_PUBLIC_BUILD) || 1 } });
