<p align="center">
  <a href="https://vocatape.com/"><img src="public/cassette.webp" alt="VocaTape 橙色磁带" width="196"></a>
</p>

<h1 align="center">VocaTape · 英语听写</h1>

<p align="center">
  听发音，敲单词，练完一组再专练错词。免费使用，无需注册。
</p>

<p align="center">
  <strong><a href="https://vocatape.com/">打开 vocatape.com</a></strong> ·
  <a href="https://github.com/juju-w/echotype/releases/latest/download/VocaTape.html">下载完整离线版</a> ·
  <a href="SOURCES.md">数据来源与许可</a> ·
  <a href="https://github.com/juju-w/echotype/issues">反馈问题</a>
</p>

## 开始听写

1. 打开 [VocaTape](https://vocatape.com/)，选一本词库。第一次练习可以直接点「开始听写」，从雅思听力核心词的第 01 组开始。
2. 听到发音后直接输入。绿色表示该字母正确，红色表示需要修改。输入词组时记得打空格，例如 `mineral water`。
3. 答题后查看音标、中文释义和拼写差异。错词自动记入错词本，也可以点书签手动收藏。
4. 完成一组后点「只练错词」立即复习，或到「错词本」跨组复习、导出 CSV。

右上角的太阳或月亮图标可以切换「跟随系统」「浅色」「深色」。默认跟随设备，系统切换日夜时页面会一起变化。手动选择保存在当前浏览器，独立离线版也能用。

| 想做什么 | 操作 |
| --- | --- |
| 再听一次 | 按 `Tab` 或点喇叭。查看答案时也可以重听 |
| 纠正拼写 | 按退格键修改。输满后仍有错误时，留有 0.7 秒修改时间 |
| 提交或看答案 | 按 `Enter` 提交，留空按 `Enter` 查看答案 |
| 进入下一题 | 按 `Enter` 立即继续。默认答对等 3 秒，答错或查看答案等 7 秒 |
| 暂停自动切题 | 点倒计时，或在「练习设置」里关闭自动继续 |
| 换口音和语速 | 在听写页选自动、英音或美音，语速可设为 0.8×、1.0× 或 1.2× |

iPhone 上的单词发音使用媒体音量。如果从主屏幕切回应用后听不到发音，点一次「重听」会重新连接媒体播放通道并播放当前单词。网页内的「键盘与提示音」音量只控制操作反馈。

手机键盘展开时，左上角的练习菜单可以切换词库、分组或返回首页。桌面端按 `Esc` 退出输入框后，按 `Tab` 可在控件间移动。练习设置还可以调节键盘与提示音、减少动效。

## 词库与发音

**12 套词库，共 15,110 个不同的单词和词组。** 同一个词可以出现在多本词库里，各词库单独记录分组进度。三套雅思词库合计去重后有 9,045 个词条。

- **分层随机**适合日常练习。每组最多 20 条，按难度和词组比例分配，已发布的组序保持稳定。重新练习时可以在组内打乱顺序。
- **场景专项**适合集中练习某一类表达。雅思听力核心词由项目按 100 个场景选编，包含 1,735 个单词和 265 个词组。详见[选词方法和场景目录](data/README.md)。
- **雅思综合词汇**可按 19 个主题展开查看 376 组，输入主题或单词可直接找组。**四级常用词**另有学习表达、人际交往、工作生活和常见易错词 4 组专项。
- **PET 等词库**直接显示分层组，可按组号或单词查找。发音来源不影响分组，固定口音后只播放该口音。

旧版真人组的答题历史、已练词数和错词仍保留。返回同一词库时会接着上次的常规组或专项练习，没有相应记录时从第 01 组开始。不同编排的组内进度单独计算。

<details>
<summary>查看各词库的词条数、分组数和真人录音覆盖量</summary>

| 词库 | 收录 | 分层组数 | 有真人发音 |
|---|---:|---:|---:|
| 雅思听力核心词 | 2,000 | 100 | 854 |
| 雅思综合词汇 | 7,298 | 365 | 3,550 |
| 雅思考试词汇 | 5,040 | 252 | 2,414 |
| 小学英语（三至六年级） | 816 | 41 | 325 |
| 初中英语 | 1,603 | 81 | 755 |
| 高中英语 | 3,677 | 184 | 1,778 |
| 四级常用词 | 3,871 | 194 | 1,966 |
| 六级常用词 | 5,407 | 271 | 2,701 |
| 英语专四 | 4,340 | 217 | 2,130 |
| 英语专八 | 12,410 | 621 | 6,013 |
| PET 备考词汇 | 2,547 | 128 | 1,271 |
| 牛津常用词 | 3,461 | 174 | 1,701 |

各词库合计收录 52,470 项。表中「有真人发音」指至少有一种口音提供真人录音的词条数。词表由项目整理，供备考练习使用。

</details>

[完整词表 CSV](data/听写词库.csv) · [英美音轨清单](data/音轨清单.csv) · [数据处理与检查](data/README.md)

## 离线练习与进度

| 方式 | 适用场景 | 保存进度 |
| --- | --- | --- |
| [网页版](https://vocatape.com/) | 手机或电脑直接练习，发音随使用缓存 | 自动保存到当前浏览器，可通过邮箱登录跨设备合并 |
| [独立 HTML](https://github.com/juju-w/echotype/releases/latest/download/VocaTape.html) | 约 309 MiB，包含全部词库与音频。下载后用桌面浏览器打开 | 保存在本机，可导入导出备份 |

要把 VocaTape **添加到 iPhone 主屏幕**，用 Safari 打开 [VocaTape 最新版](https://vocatape.com/latest)，点「分享 → 添加到主屏幕」。如果菜单里没看到该选项，先展开「查看更多」。更换图标时，请先从旧图标进入「练习设置 → 导出进度」，确认新入口能看到学习记录后再移除旧图标。

**邮箱登录**在网页右上角点「登录」，输入邮箱，填写收到的 6 位验证码。首次验证自动注册并合并当前访客进度和错词。每台设备单独保持登录，打开网页或练习时成功同步，登录有效期就会从这次使用起延长至 90 天。换设备时用同一邮箱重新获取验证码。验证码 10 分钟内有效，每次只能用一次。邮件由 Resend 发送，详见[登录和数据说明](backend/邮箱登录.md)。

**跨设备同步**会合并作答、分组和错词记录。断网时可以继续练习，联网后重新打开页面，或点「账号 → 立即同步」。口音、音量和主题保存在各设备上。首次登录新设备会恢复历史，之后只传输新增的记录。退出账号前请确认页面显示「已同步」。

**从旧网址或离线版迁移**时，先在原页面点「练习设置 → 导出进度」，再到新页面点「合并备份」选择 JSON 文件。重复记录会自动去重。浏览器会为不同域名、不同本地路径分别存储记录，移动离线文件或清理浏览器数据前建议先备份。

## 在本地运行

使用 Node.js 24 和 npm。仓库包含发音文件，首次下载较大。

```sh
git clone --depth 1 https://github.com/juju-w/echotype.git
cd echotype
npm ci
npm run dev
```

按终端提示打开本地网址即可练习。只运行前端无需配置 Cloudflare。要测试完整构建和本地 D1 同步服务，可在项目根目录运行以下命令。

```sh
npm test
npm run build
npx wrangler d1 execute echotype-progress --local --file=backend/schema.sql
npm run preview -- --ip 127.0.0.1 --port 8787
```

构建产物为 `dist/` 和 `offline/VocaTape.html`。本地预览地址为 [127.0.0.1:8787](http://127.0.0.1:8787/)。若本机监听大量音频文件时出错，在 macOS 或 Linux 上可用 `CHOKIDAR_USEPOLLING=1 CHOKIDAR_INTERVAL=5000 npm run preview -- --ip 127.0.0.1 --port 8787`。

<details>
<summary>自行部署、项目结构和发音实验</summary>

### 部署到 Cloudflare

1. 在自己的 Cloudflare 账户下创建 Worker 和 D1 数据库，在 [wrangler.jsonc](wrangler.jsonc) 中替换 Worker 名称、数据库名称与 ID，并核对限流配置。
2. 用自己的数据库名执行 `npx wrangler d1 execute 你的数据库名 --remote --file=backend/schema.sql` 初始化数据库。先运行 `npm run build`，再运行 `npm run deploy`。
3. 域名在 Cloudflare 激活后，可按[自定义域名说明](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)绑定 Worker。邮箱登录和进度同步使用同域 API，未配置时仍可在本机练习，详见[配置说明](backend/邮箱登录.md)。

[GitHub Actions](.github/workflows/ci.yml) 运行测试、构建、词表一致性检查与 Worker 打包检查。仅原仓库 `main` 的推送会部署到线上站点，版本标签触发[离线版发布](https://github.com/juju-w/echotype/releases)。如需在自己的仓库自动部署，请同步调整工作流的仓库和 Worker 名称，并配置自己的账户变量与部署密钥。

### 项目结构

| 模块 | 责任与扩展方法 |
|---|---|
| 词条与分组 | `src/catalog.js` 读取 `books.txt`、`lexicon.json` 和音频索引。已发布的组序保存在 `published.json`，词表无需场景。修改已有词条编号时应保留迁移映射。 |
| 题型 | `src/tasks.js` 提供出题、判分和错词描述，`src/Exercises.jsx` 提供对应作答方式。新增题型时注册题型编号、版本、判分与视图，检查主流程中对应的快捷键和提示。 |
| 会话与记录 | `src/main.jsx` 管理输入、回放、倒计时和切题。`src/core.js` 从作答记录计算进度、错词和题型表现，已开始的轮次保留题序。 |
| 本机与同步 | `src/storage.js` 先暂存，再写入 IndexedDB。`src/sync.js` 加密并合并学习记录。`backend/worker.js` 按账号与事件去重，无需理解具体题型。changes 表保存完整的加密记录，vaults 表缓存最近的加密压缩快照。 |
| 语音和离线 | `src/voices.js` 按词条与口音选择来源，`src/audio.js` 管理音轨、重听、语速及键音，`scripts/prepare.mjs` 校验音频并打包缓存和独立文件。 |

当前版本按标准化英文拼写生成词条编号。同形词如需按多个义项独立教学，应先扩展义项编号与旧记录的映射。

### 发音实验

自动模式依次选择 Word Atlas 成品录音、真人录音和预生成的 Kokoro 音频。同类先英音后美音。网页按词加载，同一请求返回两种口音，预取后续题目。网页和离线版均无需实时合成。

[Colab 发音对照实验](experiments/voice-pilot.ipynb) 用 12 个词条比较英美音候选与原录音。实验结果不会自动写入站点。笔记本尚未在 GPU 上完成验收。

</details>

## 来源与许可

- [Word Atlas contributors — CC BY 4.0](licenses/Word-Atlas.md) 提供综合词库、部分释义、分级、音标和成品合成录音。
- [ECDICT — MIT](licenses/ECDICT.txt) 提供词库标签和部分释义。[mikigo/english-chinese-words — Apache 2.0](licenses/english-chinese-words.txt) 用于小学与专四专八词头分类。
- 真人录音来自 Wikimedia Commons 和 Lingua Libre，按[每条原件的作者及许可](src/recordings.json)分发。词表经过整理和改编，PET 为对照练习集，牛津常用词按 ECDICT 标签筛选。各版本和使用范围见 [SOURCES.md](SOURCES.md)。

词库、录音、字体和依赖分别保留原有许可。详见[完整来源与改动说明](SOURCES.md)、[许可文件](licenses/)及[逐条录音署名](src/recordings.json)。

## 反馈问题

欢迎通过 [GitHub Issues](https://github.com/juju-w/echotype/issues) 提交反馈。遇到发音或释义问题，请附上词库、组号、英文词条和所选口音。遇到界面问题，请注明设备和浏览器。请勿上传邮箱验证码、进度备份或部署密钥。
