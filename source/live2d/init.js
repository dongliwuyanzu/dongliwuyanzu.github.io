/* 二次元 Live2D 看板娘：Shizuku（Cubism 2）/ Haru（Cubism 4），资源全部本地化 */
(function () {
  function boot() {
    if (!window.L2D_WIDGET || typeof window.L2D_WIDGET.createWidget !== 'function') {
      console.warn('[live2d] L2D_WIDGET 未加载');
      return;
    }

    window.L2D_WIDGET.createWidget({
      position: 'bottom-left',
      size: 280,
      transitionDuration: 1000,
      primaryColor: 'rgba(23, 67, 111, 0.92)',
      model: [
        {
          path: '/live2d/models/shizuku/shizuku.model.json',
          tips: {
            welcomeMessage: [
              '你好呀，我是 Shizuku～欢迎来到尚老师的记录本！',
              '欢迎回来，教学实践和项目复盘都在这里。'
            ],
            messages: [
              '抓包、写代码、备课，累了就歇一会儿～',
              '本站不写论文，只记能复现的东西。',
              '固定每周三 20:00、周六 10:00 更新。',
              '想找文章？右上角搜索直接输关键词。',
              '点我头顶的小菜单，可以换成 Haru 哦～'
            ],
            duration: 3500,
            interval: 7000,
            typing: { param: 'PARAM_MOUTH_OPEN_Y', speed: 120 }
          }
        },
        {
          path: '/live2d/models/haru/haru_greeter_t03.model3.json',
          tips: {
            welcomeMessage: [
              '嗨，我是 Haru～今天也来一起折腾网络实验吗？',
              '欢迎回到尚老师的记录本！'
            ],
            messages: [
              'TCP 三次握手，画张时序图就清楚了～',
              '遇到报错别慌，先看日志再改配置。',
              '记得喝水，也记得给文章配张图。',
              '点小菜单可以切换回 Shizuku。'
            ],
            duration: 3500,
            interval: 7000,
            typing: { param: 'ParamMouthOpenY', speed: 120 }
          }
        }
      ]
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
