async function recognize() {
  return {
    text: "已知函数 f(x)=ax^2+bx+c 的图像经过两点，求参数范围。",
    confidence: 0.72,
    provider: "mock"
  };
}

module.exports = {
  recognize
};
