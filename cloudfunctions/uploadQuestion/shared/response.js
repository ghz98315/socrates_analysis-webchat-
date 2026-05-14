function success(data) {
  return {
    ok: true,
    data
  };
}

function failure(code, message, detail) {
  return {
    ok: false,
    error: {
      code,
      message,
      detail
    }
  };
}

module.exports = {
  success,
  failure
};
