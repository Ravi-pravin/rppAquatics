const MONGO_URI_PATTERN = /mongodb(?:\+srv)?:\/\/\S+/gi;

export const redactSensitiveData = (value, extraSecrets = []) => {
  let text = String(value ?? '');

  for (const secret of extraSecrets) {
    if (secret) {
      text = text.split(secret).join('[redacted]');
    }
  }

  return text.replace(MONGO_URI_PATTERN, '[redacted]');
};
