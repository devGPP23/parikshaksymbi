const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const isUuid = (value) => typeof value === "string" && UUID_REGEX.test(value.trim());

export const validateUuidParams =
  (...paramNames) =>
  (req, res, next) => {
    for (const name of paramNames) {
      const value = req.params?.[name];
      if (!isUuid(value)) {
        return res.status(400).json({ error: `Invalid ${name} format.` });
      }
    }
    return next();
  };
