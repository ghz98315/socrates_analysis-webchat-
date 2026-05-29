const printCartKey = "library.printCart";
const questionListKey = "question.list";

function typeLabel(type) {
  if (Number(type) === 1) {
    return "选择题";
  }
  if (Number(type) === 2) {
    return "填空题";
  }
  return "解答题";
}

function getPrintCart() {
  return wx.getStorageSync(printCartKey) || [];
}

function savePrintCart(cart) {
  wx.setStorageSync(printCartKey, cart);
}

function toCartMap(questions) {
  return questions.reduce((memo, question) => {
    if (question && question._id) {
      memo[question._id] = true;
    }
    return memo;
  }, {});
}

function toView(question) {
  return Object.assign({}, question, {
    typeLabel: typeLabel(question.question_type),
    tags: Array.isArray(question.tags) ? question.tags : [],
    hasFigureImage: Boolean(question.figure_image_url)
  });
}

Page({
  data: {
    keyword: "",
    statusFilter: 1,
    typeFilter: "all",
    questions: [],
    cart: [],
    cartMap: {},
    cartCount: 0,
    isLoading: false
  },

  onLoad() {
    this.restoreCart();
    this.loadQuestions();
  },

  onShow() {
    this.restoreCart();
  },

  restoreCart() {
    const cart = getPrintCart();
    this.setData({
      cart,
      cartMap: toCartMap(cart),
      cartCount: cart.length
    });
  },

  loadQuestions() {
    if (!wx.cloud) {
      wx.showToast({ title: "云环境未初始化", icon: "none" });
      return;
    }

    this.setData({ isLoading: true });
    wx.cloud.callFunction({
      name: "listQuestions",
      data: {
        keyword: String(this.data.keyword || ""),
        status: this.data.statusFilter,
        question_type: this.data.typeFilter
      },
      success: (res) => {
        const result = res.result || {};
        if (!result.ok || !result.data || !Array.isArray(result.data.questions)) {
          const message = result.error && result.error.message ? result.error.message : "题库查询失败";
          wx.showToast({ title: message, icon: "none" });
          console.error("listQuestions failed", JSON.stringify(result));
          this.setData({ questions: [] });
          return;
        }

        wx.setStorageSync(questionListKey, result.data.questions);
        this.setData({
          questions: result.data.questions.map(toView)
        });
      },
      fail: (error) => {
        wx.showToast({ title: "题库查询失败", icon: "none" });
        console.error("listQuestions call failed", JSON.stringify(error));
        this.setData({ questions: [] });
      },
      complete: () => {
        this.setData({ isLoading: false });
      }
    });
  },

  handleKeywordInput(event) {
    this.setData({ keyword: event.detail.value });
    this.loadQuestions();
  },

  handleFilter(event) {
    const dataset = event.currentTarget.dataset || {};
    const kind = String(dataset.kind || "");
    const value = Number(dataset.value);

    if (kind === "status") {
      this.setData({
        statusFilter: this.data.statusFilter === value ? "all" : value
      });
    }

    if (kind === "type") {
      this.setData({
        typeFilter: this.data.typeFilter === value ? "all" : value
      });
    }

    this.loadQuestions();
  },

  handleToggleCart(event) {
    const id = String((event.currentTarget.dataset || {}).id || "");
    const question = this.data.questions.find((item) => item._id === id);
    if (!question) {
      return;
    }

    const cart = this.data.cart.slice();
    const index = cart.findIndex((item) => item._id === id);
    if (index >= 0) {
      cart.splice(index, 1);
    } else {
      cart.push(question);
    }

    savePrintCart(cart);
    this.setData({
      cart,
      cartMap: toCartMap(cart),
      cartCount: cart.length
    });
  },

  handleCropFigure(event) {
    const id = String((event.currentTarget.dataset || {}).id || "");
    const question = this.data.questions.find((item) => item._id === id);
    if (!question || !question.image_url) {
      wx.showToast({ title: "原题图片不存在", icon: "none" });
      return;
    }

    wx.showLoading({ title: "准备图片" });
    wx.cloud.downloadFile({
      fileID: question.image_url,
      success: (res) => {
        wx.hideLoading();
        if (!res.tempFilePath) {
          wx.showToast({ title: "图片下载失败", icon: "none" });
          return;
        }
        wx.navigateTo({
          url: `/pages/intake/crop/index?mode=figure&questionId=${encodeURIComponent(id)}&path=${encodeURIComponent(res.tempFilePath)}`
        });
      },
      fail: (error) => {
        wx.hideLoading();
        wx.showToast({ title: "图片下载失败", icon: "none" });
        console.error("download question image failed", JSON.stringify(error));
      }
    });
  },

  handleFigureUpdated(payload) {
    const questionId = payload && payload.questionId;
    const figureImageUrl = payload && payload.figureImageUrl;
    if (!questionId || !figureImageUrl) {
      return;
    }

    const updateQuestion = (question) =>
      question._id === questionId
        ? Object.assign({}, question, {
            figure_image_url: figureImageUrl,
            hasFigureImage: true
          })
        : question;
    const questions = this.data.questions.map(updateQuestion);
    const cart = this.data.cart.map(updateQuestion);

    savePrintCart(cart);
    wx.setStorageSync(questionListKey, questions);
    this.setData({
      questions,
      cart,
      cartMap: toCartMap(cart),
      cartCount: cart.length
    });
  },

  handlePrintPreview() {
    if (Number(this.data.cartCount || 0) === 0) {
      wx.showToast({ title: "先选择几道题", icon: "none" });
      return;
    }

    wx.navigateTo({
      url: "/pages/library/print_preview/index"
    });
  }
});
