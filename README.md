# WakeSnap-Open · AI 防赖床闹钟（开源 PWA 版）

> ⏰ 拍照打卡 / 本地 AI 物体识别，完成任务才能关掉闹铃。
> 纯前端 Progressive Web App —— **所有图像与 AI 推理 100% 在你的设备浏览器本地完成，绝不上传任何图片到服务器**。

开源协议：[MIT](./LICENSE)

---

## ⚠️ 重点风险警告（务必先读）

> **⚠️重要提醒：本项目为PWA网页闹钟，手机系统后台休眠策略会杀死浏览器进程，有可能闹钟漏响！仅作为备用闹钟，不要作为唯一起床闹钟。光线差会导致AI识别失败。**

展开说：

- **会漏响**：手机系统会冻结/杀死后台浏览器进程，网页定时器随之停止。睡觉时请保持 WakeSnap 页面处于前台、屏幕亮起（设置里可开启"屏幕常亮"）并插好电源；即便如此仍无法保证 100% 触发。
- **务必双保险**：请同时设置系统原生闹钟作为主闹钟，本项目只作备用/玩具。
- **依赖光线**：AI 识别依赖摄像头画面质量。夜里不开灯，拍照比对与物体识别大概率失败（过暗时应用会直接提示"请开灯"）。
- **数据全在本机**：闹钟、参考照片、设置全部存于浏览器 localStorage，清空浏览器数据即丢失，且不跟随账号同步。

以上警告同样展示在应用首页显著位置与设置页中。

---

## 核心功能

### 1. 基础闹钟

- 设置闹钟时间、重复周期（周一~周日自由勾选，不勾 = 每天）、铃声、音量、备注。
- 触发时**全屏接管页面**，循环播放刺耳铃声（WebAudio 实时合成，共 4 款）+ 手机震动，**没有一键关闭按钮**。
- PWA 支持：`manifest.json` + Service Worker 静态资源缓存，可"添加到主屏幕"当 App 用。

### 2. 任务模式 A：📷 拍照打卡

- 预先拍摄一张参考照片（如卧室门口视角），保存在本机浏览器。
- 闹钟响起后，站到相近位置重新拍摄一张，与参考照片做**相似度比对**（本地计算：32×32 灰度网格 + 归一化余弦相似度 + 灰度直方图交集加权）。
- 相似度达标才能关闭闹铃；页面实时显示相似度进度条，帮助对准角度。
- 灵敏度滑块可调（0~100 → 相似度阈值 50%~92%）。

### 3. 任务模式 B：🎯 AI 物体识别（浏览器本地推理）

- 内置目标物体：**水杯 🥤 / 拖鞋 🩴 / 牙刷 🪥 / 脸盆 🪣 / 手机 📱**。
- 闹钟触发后随机指定一个目标（例如"请拍摄：水杯"），用摄像头实时识别，**置信度达到阈值并稳定保持约 1 秒**（连续 8 帧）才判定完成。
- 检测引擎为 [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/object_detector/web_js) 的 `ObjectDetector`，默认模型为官方 **EfficientDet-Lite0**（COCO 80 类，约 6.9MB，构建时自托管到本站，推理完全在浏览器本地）。
- 识别灵敏度可调（0~100 → 置信度阈值 30%~90%）。
- 关于 "YOLO-nano"：MediaPipe 官方模型库目前**没有**现成的 YOLO-nano 模型可分发。本项目走 MediaPipe 标准 TFLite 接口，想用 YOLO-nano 时，用 [Ultralytics 导出](https://docs.ultralytics.com/integrations/tflite/) 带 MediaPipe 元数据的 `.tflite` 覆盖 `public/models/object_detector.tflite` 即可（详见下文"更换检测模型"）。

### 4. 简单防作弊（基础拦截，不追求 100%）

- 检测**屏幕反光/对屏拍摄**：拿另一台手机把照片/视频对着镜头时，画面通常呈大面积过曝高光或偏蓝亮斑，应用按像素占比启发式拦截并提示"疑似屏幕"。
- 画面过暗（夜间没开灯）会直接拦截并提示开灯。
- 可在设置中整体开关。

### 5. 设置页

- 闹钟列表管理（新增 / 编辑 / 删除 / 启用开关 / **试响**预演完整流程）。
- 拍照比对灵敏度、物体识别灵敏度全局调节（实时显示换算后的阈值）。
- 铃声选择与试听、音量调节。
- 清晰的风险提示模块、目标物体一览、一键清空本地数据。

### 逃生通道

严格执行"完成任务才能关闭"，但保留了 **"紧急关闭 · 长按 5 秒"** 按钮（带进度条），防止光线极端不足时被闹铃卡死——长按设计保证它依然"无法简单关闭"。

---

## 本地运行部署

### 环境要求

- Node.js ≥ 18.18（建议 20/22）
- npm（或其他包管理器）

### 步骤

```bash
# 1. 安装依赖（会自动执行 setup-assets：复制 MediaPipe wasm 到 public/，
#    并尽力下载官方检测模型到 public/models/，离线可用；失败不影响安装，
#    运行时会回退到官方远程地址）
npm install

# 2a. 电脑上开发调试（localhost 是安全上下文，摄像头可用）
npm run dev
#    打开 http://localhost:3000

# 2b. 生产构建 + 启动
npm run build
npm start
```

### 📱 手机上使用（重要：摄像头需要 HTTPS）

浏览器的 `getUserMedia` 只在**安全上下文**（HTTPS 或 localhost）可用。用 `http://192.168.x.x:3000` 这样的局域网地址在手机上打开时，摄像头会被浏览器直接拒绝。

三种解决方案：

| 方案 | 命令/做法 | 适用 |
| --- | --- | --- |
| 自签证书本地调试 | `npm run dev:https`（等价 `next dev --experimental-https`），手机访问提示的 `https://192.168.x.x:3000`，信任证书 | 局域网开发调试 |
| mkcert 等工具 | 用 [mkcert](https://github.com/FiloSottile/mkcert) 给局域网 IP 签发证书后反代 | 长期家用 |
| 部署到公网 | 部署到 Vercel / Netlify / 自有服务器（任何静态托管 + HTTPS） | 正式使用，推荐 |

### 添加到手机桌面（PWA 安装）

1. 用浏览器打开站点（须 HTTPS）。
2. Android Chrome：菜单 →「添加到主屏幕/安装应用」；iOS Safari：分享 →「添加到主屏幕」。
3. 从桌面图标启动即进入全屏 standalone 模式。

---

## 项目结构

```
WakeSnap-Open/
├── next.config.ts               # Next.js + next-pwa(维护分支) 与 Service Worker 缓存配置
├── package.json
├── public/
│   ├── manifest.json            # PWA 清单
│   ├── icons/                   # 图标（由 scripts/generate-icons.ps1 生成）
│   ├── models/                  # 检测模型（setup-assets 下载/可自行替换，git 忽略）
│   └── mediapipe/wasm/          # MediaPipe wasm 运行时（setup-assets 复制，git 忽略）
├── scripts/
│   ├── setup-assets.mjs         # postinstall：复制 wasm + 下载模型
│   └── generate-icons.ps1       # GDI+ 生成全套 PWA 图标（Windows）
└── src/
    ├── app/
    │   ├── layout.tsx           # 根布局 + PWA 元数据 + 全局闹钟调度器
    │   ├── page.tsx             # 首页：时钟/倒计时/闹钟列表/风险提示
    │   ├── settings/page.tsx    # 设置页
    │   ├── ring/page.tsx        # 响铃页入口
    │   └── globals.css          # 深色移动优先样式（无 UI 框架）
    ├── components/
    │   ├── AlarmScheduler.tsx   # 每秒调度：到点跳转响铃页 + 音频解锁
    │   ├── RingingScreen.tsx    # 响铃全屏：铃声/震动/任务区/长按紧急关闭
    │   ├── AlarmCard.tsx        # 闹钟条目
    │   ├── AlarmEditor.tsx      # 新增/编辑弹层（含参考照片拍摄）
    │   ├── PhotoCompareTask.tsx # 任务A：拍照比对
    │   ├── ObjectDetectTask.tsx # 任务B：物体识别
    │   └── RiskNotice.tsx       # 风险提示模块
    ├── hooks/
    │   ├── useCamera.ts         # 摄像头生命周期
    │   └── useWakeLock.ts       # 屏幕常亮
    └── lib/
        ├── types.ts             # 数据类型
        ├── constants.ts         # 风险文案/默认值/目标物体表/灵敏度换算
        ├── storage.ts           # localStorage 封装（wakesnap: 前缀）
        ├── alarmEngine.ts       # 触发时间计算/倒计时（纯函数）
        ├── audio.ts             # WebAudio 铃声合成器
        ├── imageCompare.ts      # 图片相似度算法
        ├── antiCheat.ts         # 屏幕反光/过暗启发式
        └── detector.ts          # MediaPipe ObjectDetector 封装（本地→远程回退）
```

### Service Worker 说明

项目通过 [`@ducanh2912/next-pwa`](https://github.com/DuCanhGH/next-pwa)（`next-pwa` 的活跃维护分支，原版已停维护）在**构建时**生成 `public/sw.js` 并自动注册：

- 常规静态资源（JS/CSS/HTML/图标）预缓存 → 离线可打开；
- 体积较大的 AI 资源（模型约 7MB + wasm 约 35MB）**不进预缓存**，改为运行时 CacheFirst：首次使用后缓存，之后离线可用。

开发模式（`npm run dev`）自动禁用 SW，避免旧缓存干扰调试。`sw.js` 与下载的 AI 资源均已加入 `.gitignore`。

### 更换检测模型（例如自训练 YOLO-nano）

1. 训练并导出带 MediaPipe 元数据的 TFLite 模型（Ultralytics：`yolo export format=tflite`，需含 Normalize/DetectionOutput 元数据以满足 MediaPipe ObjectDetector 要求）。
2. 覆盖 `public/models/object_detector.tflite`（或修改 `src/lib/detector.ts` 中的路径）。
3. 若新增了类别（如"拖鞋 slipper"），在 `src/lib/constants.ts` 的 `TARGET_OBJECTS` 中补上映射即可参与随机。

### 已知限制

- 内置 COCO 模型**没有"拖鞋"类别**（COCO 80 类不含任何鞋类），因此"拖鞋"保留在内置列表展示但**不参与随机抽取**；"脸盆"映射到 `sink`（洗手池/水槽）类别，拍脸盆/水池都可能命中。换自训练模型后可放开。
- iOS Safari 不支持 Screen WakeLock，"屏幕常亮"在 iOS 上不生效。
- 浏览器自动播放策略要求先有交互：打开应用后随便点一下页面即可解锁闹铃音频（正常使用流程必然满足）。

---

## 常见问题（FAQ）

**Q：闹钟到点没响？**
A：多为页面被切后台/手机锁屏导致定时器冻结——这正是首页警告的 PWA 固有风险。请保持前台 + 常亮 + 供电，并以系统闹钟为主。

**Q：拍照比对总是不通过？**
A：站到与参考照片相近的位置与角度；确认光线充足；或在设置中调低"拍照比对灵敏度"。

**Q：识别不到目标物体？**
A：确认物体在画面中央、光线充足、正对镜头并保持约 1 秒；也可调低"物体识别灵敏度"。

**Q：数据会同步吗？换手机怎么办？**
A：不会同步。所有数据仅在本机浏览器 localStorage，换设备/清浏览器数据需重新配置。

**Q：我的照片会被上传吗？**
A：不会。本仓库是纯前端项目，没有任何后端接口；比对与识别全部在本机浏览器内完成，唯一的外网请求是首次使用时从官方地址下载 AI 模型文件（只下载，不上传）。

---

## 关于商业增强版

本仓库（WakeSnap-Open）是**开源 PWA 演示版**，专注展示"本地 AI 任务关闹铃"的完整思路，受 PWA 形态限制存在漏响等固有风险。

商业增强版基于原生 App 实现，具备：可靠的后台响铃与系统级闹钟能力、锁屏任务、更多任务类型与模型等。

👉 商业增强版了解入口：【外部链接】（占位，发布时替换为正式地址）

---

## 参与贡献

欢迎通过以下方式参与本项目：

- 🐛 发现 Bug 或有功能建议：请提 [Issue](../../issues)
- 🔧 代码贡献：Fork → 修改 → 提交 [Pull Request](../../pulls)（请保持中文注释与现有代码风格，提交前跑通 `npm run build`）
- ⭐ 觉得有用的话，点个 Star 让更多人看到

## 开源协议

[MIT](./LICENSE) — 可自由使用、修改与分发，但请保留版权与许可声明。
