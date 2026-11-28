/**
 * Turns every error into `{ status: "error", message }` with a sensible
 * HTTP status, so the screens can show the message as-is.
 */
function notFound(req, res) {
  res.status(404).json({ status: "error", message: `No API route for ${req.method} ${req.path}` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message || "Something went wrong";

  // Prisma: unique value already used (SKU, barcode, email …)
  if (err.code === "P2002") {
    status = 409;
    const field = String(err.meta?.target || "");
    message = field.includes("barcode")
      ? "Another product already has this barcode"
      : field.includes("sku")
        ? "Another product already has this SKU"
        : field.includes("email")
          ? "Someone already uses this email"
          : field.includes("name")
            ? "That name is already in use"
            : "That value is already in use";
  }
  // Prisma: record not found / linked rows prevent delete
  if (err.code === "P2025") {
    status = 404;
    message = "That record no longer exists";
  }
  if (err.code === "P2003") {
    status = 409;
    message = "It's still used by other records, so it can't be deleted";
  }
  if (err.type === "entity.parse.failed") {
    status = 400;
    message = "The request body is not valid JSON";
  }

  if (status >= 500) console.error("[error]", err);
  res.status(status).json({ status: "error", message: status >= 500 && process.env.NODE_ENV === "production" ? "Server error — check the logs" : message });
}

module.exports = { notFound, errorHandler };
