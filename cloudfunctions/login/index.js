const cloud = require("wx-server-sdk");
const { COLLECTIONS, INITIAL_AI_CREDIT } = require("./shared/config");
const { requireOpenId } = require("./shared/auth");
const { success, failure } = require("./shared/response");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();

exports.main = async () => {
  try {
    const openid = requireOpenId(cloud);
    const users = db.collection(COLLECTIONS.USERS);
    const existing = await users.where({ openid }).limit(1).get();

    if (existing.data.length > 0) {
      return success({
        user: existing.data[0]
      });
    }

    const now = Date.now();
    const user = {
      openid,
      credit_balance: INITIAL_AI_CREDIT,
      created_at: now,
      settings: {
        defaultSubject: "math"
      }
    };
    const created = await users.add({ data: user });

    return success({
      user: {
        _id: created._id,
        ...user
      }
    });
  } catch (error) {
    const code = error.code || "SERVER_ERROR";
    const message = code === "UNAUTHORIZED" ? "请先完成登录" : "登录初始化失败";
    return failure(code, message, error.message);
  }
};
