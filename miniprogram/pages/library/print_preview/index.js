const printCartKey = "library.printCart";

const groupMeta = [
  { type: 1, title: "选择题" },
  { type: 2, title: "填空题" },
  { type: 3, title: "解答题" }
];

function getPrintCart() {
  return wx.getStorageSync(printCartKey) || [];
}

function emptyGroups() {
  return groupMeta.map((item) => Object.assign({}, item, { questions: [] }));
}

function renderGroups(questions) {
  return groupMeta.map((item) =>
    Object.assign({}, item, {
      questions: questions.filter((question) => Number(question.question_type) === item.type)
    })
  );
}

Page({
  data: {
    questionIds: [],
    groups: emptyGroups(),
    isLoading: false,
    isGeneratingBlank: false,
    isGeneratingAnswer: false
  },

  onLoad() {
    const cart = getPrintCart();
    const questionIds = cart.map((question) => question._id).filter(Boolean);
    this.setData({ questionIds });
    this.loadPreview(questionIds);
  },

  loadPreview(questionIds) {
    if (questionIds.length === 0) {
      this.setData({ groups: emptyGroups() });
      return;
    }

    this.setData({ isLoading: true });
    wx.cloud.callFunction({
      name: "buildPrintPreview",
      data: { questionIds },
      success: (res) => {
        const result = res.result || {};
        if (!result.ok || !result.data || !Array.isArray(result.data.questions)) {
          const message = result.error && result.error.message ? result.error.message : "组卷预览失败";
          wx.showToast({ title: message, icon: "none" });
          console.error("buildPrintPreview failed", JSON.stringify(result));
          return;
        }

        this.setData({
          groups: renderGroups(result.data.questions)
        });
      },
      fail: (error) => {
        wx.showToast({ title: "组卷预览失败", icon: "none" });
        console.error("buildPrintPreview call failed", JSON.stringify(error));
      },
      complete: () => {
        this.setData({ isLoading: false });
      }
    });
  },

  handleGenerateBlank() {
    this.generate("blank");
  },

  handleGenerateAnswer() {
    this.generate("answer");
  },

  generate(kind) {
    const questionIds = this.data.questionIds || [];
    if (questionIds.length === 0) {
      wx.showToast({ title: "组卷篮为空", icon: "none" });
      return;
    }

    this.setData(kind === "blank" ? { isGeneratingBlank: true } : { isGeneratingAnswer: true });
    wx.cloud.callFunction({
      name: "generatePdf",
      data: { questionIds, kind },
      success: (res) => {
        const result = res.result || {};
        if (!result.ok || !result.data || !result.data.fileId) {
          const message = result.error && result.error.message ? result.error.message : "PDF 生成失败";
          wx.showToast({ title: message, icon: "none" });
          console.error("generatePdf failed", JSON.stringify(result));
          return;
        }

        wx.showModal({
          title: "PDF 已生成",
          content: result.data.fileId,
          confirmText: "分享",
          cancelText: "打开",
          success: (modalRes) => {
            if (modalRes.confirm) {
              this.sharePdf(result.data.fileId, kind);
            } else if (modalRes.cancel) {
              this.openPdf(result.data.fileId);
            }
          }
        });
      },
      fail: (error) => {
        wx.showToast({ title: "PDF 生成失败", icon: "none" });
        console.error("generatePdf call failed", JSON.stringify(error));
      },
      complete: () => {
        this.setData(kind === "blank" ? { isGeneratingBlank: false } : { isGeneratingAnswer: false });
      }
    });
  },

  getPdfTempPath(fileId, callback) {
    wx.cloud.getTempFileURL({
      fileList: [fileId],
      success: (res) => {
        const file = res.fileList && res.fileList[0];
        if (!file || !file.tempFileURL) {
          wx.showToast({ title: "PDF 链接获取失败", icon: "none" });
          return;
        }
        wx.downloadFile({
          url: file.tempFileURL,
          success: (downloadRes) => {
            if (downloadRes.statusCode !== 200) {
              wx.showToast({ title: "PDF 下载失败", icon: "none" });
              return;
            }
            callback(downloadRes.tempFilePath);
          },
          fail: (error) => {
            wx.showToast({ title: "PDF 下载失败", icon: "none" });
            console.error("download pdf failed", JSON.stringify(error));
          }
        });
      },
      fail: (error) => {
        wx.showToast({ title: "PDF 链接获取失败", icon: "none" });
        console.error("get pdf temp url failed", JSON.stringify(error));
      }
    });
  },

  openPdf(fileId) {
    this.getPdfTempPath(fileId, (tempFilePath) => {
      wx.openDocument({
        filePath: tempFilePath,
        fileType: "pdf",
        fail: (error) => {
          wx.showToast({ title: "PDF 打开失败", icon: "none" });
          console.error("openDocument failed", JSON.stringify(error));
        }
      });
    });
  },

  sharePdf(fileId, kind) {
    if (typeof wx.shareFileMessage !== "function") {
      wx.showToast({ title: "当前微信版本不支持文件分享", icon: "none" });
      this.openPdf(fileId);
      return;
    }

    this.getPdfTempPath(fileId, (tempFilePath) => {
      wx.shareFileMessage({
        filePath: tempFilePath,
        fileName: kind === "answer" ? "错题攻克营-分析答案卷.pdf" : "错题攻克营-重做空白卷.pdf",
        success: () => {
          wx.showToast({ title: "已调起分享", icon: "success" });
        },
        fail: (error) => {
          wx.showToast({ title: "分享失败，已打开预览", icon: "none" });
          console.error("shareFileMessage failed", JSON.stringify(error));
          this.openPdf(fileId);
        }
      });
    });
  }
});
