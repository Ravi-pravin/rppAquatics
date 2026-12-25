export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: result.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      })),
    });
  }

  req.body = result.data;
  return next();
};

const formatIssues = (issues, fallbackField) =>
  issues.map((issue) => ({
    field: issue.path.join('.') || fallbackField,
    message: issue.message,
  }));

const setRequestValue = (req, key, value) => {
  try {
    req[key] = value;
  } catch {
    // Express 5 defines req.query as a getter; override it on the instance.
    Object.defineProperty(req, key, {
      value,
      configurable: true,
      enumerable: true,
      writable: true,
    });
  }
};

export const validateQuery = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.query);

  if (!result.success) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: formatIssues(result.error.issues, 'query'),
    });
  }

  setRequestValue(req, 'query', result.data);
  return next();
};

export const validateParams = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.params);

  if (!result.success) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: formatIssues(result.error.issues, 'params'),
    });
  }

  setRequestValue(req, 'params', result.data);
  return next();
};

export default validate;
