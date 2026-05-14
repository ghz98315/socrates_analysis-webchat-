function getOpenId(cloud) {
  const context = cloud.getWXContext();
  return context.OPENID || "";
}

function requireOpenId(cloud) {
  const openid = getOpenId(cloud);
  if (!openid) {
    const error = new Error("Missing openid");
    error.code = "UNAUTHORIZED";
    throw error;
  }
  return openid;
}

module.exports = {
  getOpenId,
  requireOpenId
};
