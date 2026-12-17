export function validateBody(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        path: issue.path.join(".") || "body",
        message: issue.message
      }));
      return res.status(400).json({
        success: false,
        error: details[0]?.message || "Validation failed.",
        details
      });
    }
    req.validatedBody = parsed.data;
    return next();
  };
}
