Component({
  data: {
    selected: 1,
    list: [
      {
        pagePath: "pages/library/index",
        text: "题库"
      },
      {
        pagePath: "pages/home/index",
        text: "错题录入"
      },
      {
        pagePath: "pages/profile/index",
        text: "设置"
      }
    ]
  },

  pageLifetimes: {
    show() {
      const pages = getCurrentPages();
      const current = pages[pages.length - 1];
      const route = current ? current.route : "";
      const selected = this.data.list.findIndex((item) => item.pagePath === route);
      if (selected >= 0 && selected !== this.data.selected) {
        this.setData({ selected });
      }
    }
  },

  methods: {
    handleSwitch(event) {
      const index = event.currentTarget.dataset.index;
      const item = this.data.list[index];
      if (!item) {
        return;
      }

      const pages = getCurrentPages();
      const current = pages[pages.length - 1];
      const route = current ? current.route : "";
      if (item.pagePath === route) {
        return;
      }
      wx.switchTab({
        url: `/${item.pagePath}`
      });
    }
  }
});
