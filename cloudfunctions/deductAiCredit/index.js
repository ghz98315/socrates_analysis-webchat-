const cloud = require("wx-server-sdk");
const { COLLECTIONS } = require("./shared/config");
const { requireOpenId } = require("./shared/auth");
const { success, failure } = require("./shared/response");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();
const command = db.command;

exports.main = async (event) => {
  try {
    const openid = requireOpenId(cloud);
    const reason = String(event.reason || "").trim();

    if (!reason) {
      return failure("VALIDATION_ERROR", "缺少扣费原因");
    }

    const users = db.collection(COLLECTIONS.USERS);
    const matched = await users
      .where({
        openid,
        credit_balance: command.gt(0)
      })
      .limit(1)
      .get();

    if (matched.data.length === 0) {
      return failure("INSUFFICIENT_CREDIT", "免费 AI 次数已用完");
    }

    const user = matched.data[0];
    await users.doc(user._id).update({
      data: {
        credit_balance: command.inc(-1),
        updated_at: Date.now()
      }
    });

    return success({
      credit_balance: user.credit_balance - 1
    });
  } catch (error) {
    const code = error.code || "SERVER_ERROR";
    const message = code === "UNAUTHORIZED" ? "请先完成登录" : "AI 额度扣减失败";
    return failure(code, message, error.message);
  }
};
