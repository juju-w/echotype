<p align="center">
  <a href="https://vocatape.com/"><img src="public/cassette.webp" alt="VocaTape 橙色磁带" width="196"></a>
</p>

<h1 align="center">VocaTape · 英语听写</h1>

<p align="center">
  听发音，敲单词，练完一组再专练错词。免费使用，无需注册。
</p>

<p align="center">
  <strong><a href="https://vocatape.com/">打开 vocatape.com</a></strong> ·
  <a href="https://github.com/juju-w/vocatape/releases/latest/download/VocaTape.html">下载完整离线版</a> ·
  <a href="#鸣谢">鸣谢</a> ·
  <a href="SOURCES.md">数据来源与许可</a> ·
  <a href="https://github.com/juju-w/vocatape/issues">反馈问题</a>
</p>

## 开始听写

1. 打开 [VocaTape](https://vocatape.com/)，选一本词库。第一次练习可以直接点「开始听写」，从雅思听力核心词的第 01 组开始。
2. 听到发音后直接输入。绿色表示该字母正确，红色表示需要修改。词组自动补空格，连打 `mineralwater` 或手动输入 `mineral water` 都可以。连字符、撇号和句点仍需输入。
3. 答题后查看音标、中文释义和拼写差异。错词自动记入错词本，也可以点书签手动收藏。
4. 完成一组后点「只练错词」立即复习，或到「错词本」跨组复习、导出 CSV。

右上角的 GitHub 图标直达本仓库。太阳或月亮图标可以切换「跟随系统」「浅色」「深色」。默认跟随设备，系统切换日夜时页面会一起变化。手动选择保存在当前浏览器，独立离线版也能用。

| 想做什么 | 操作 |
| --- | --- |
| 再听一次 | 按 `Tab` 或点喇叭。查看答案时也可以重听 |
| 纠正拼写 | 按退格键修改。输满后仍有错误时，留有 0.7 秒修改时间 |
| 提交或看答案 | 按 `Enter` 提交，留空按 `Enter` 查看答案 |
| 进入下一题 | 按 `Enter` 立即继续。默认答对等 3 秒，答错或查看答案等 7 秒 |
| 暂停自动切题 | 点倒计时，或在「练习设置」里关闭自动继续 |
| 换口音和语速 | 在听写页选自动、英音或美音，语速可设为 0.8×、1.0× 或 1.2× |

iPhone 上的单词发音使用媒体音量。如果从主屏幕切回应用后听不到发音，点一次「重听」会重新连接媒体播放通道并播放当前单词。网页内的「键盘与提示音」音量只控制操作反馈。

听写使用系统键盘。拼音输入法能提供候选前的拉丁字母时，页面会直接按字母判题。请用全键盘逐个输入。自动补上的空格无需单独删除。

手机键盘展开时，左上角的练习菜单可以切换词库、分组或返回首页。桌面端按 `Esc` 退出输入框后，按 `Tab` 可在控件间移动。练习设置还可以调节键盘与提示音、减少动效。

## 词库与发音

**12 套词库，共 15,110 个不同的单词和词组。** 同一个词可以出现在多本词库里，各词库单独记录分组进度。三套雅思词库合计去重后有 9,045 个词条。

- **分层随机**适合日常练习。每组最多 20 条，按难度和词组比例分配，已发布的组序保持稳定。重新练习时可以在组内打乱顺序。
- **场景专项**适合集中练习某一类表达。雅思听力核心词由项目按 100 个场景选编，包含 1,735 个单词和 265 个词组。详见[选词方法和场景目录](data/README.md)。
- **雅思综合词汇**可按 19 个主题展开查看 376 组，输入主题或单词可直接找组。**四级常用词**另有学习表达、人际交往、工作生活和常见易错词 4 组专项。
- **PET 等词库**直接显示分层组，可按组号或单词查找。发音来源不影响分组，固定口音后只播放该口音。

旧版真人组的答题历史、已练词数和错词仍保留。返回同一词库时会接着上次的常规组或专项练习，没有相应记录时从第 01 组开始。不同编排的组内进度单独计算。

<details>
<summary>查看各词库的词条数、分组数和 Word Atlas 覆盖量</summary>

| 词库 | 收录 | 分层组数 | Word Atlas |
|---|---:|---:|---:|
| 雅思听力核心词 | 2,000 | 100 | 1,604 |
| 雅思综合词汇 | 7,298 | 365 | 7,297 |
| 雅思考试词汇 | 5,040 | 252 | 3,618 |
| 小学英语（三至六年级） | 816 | 41 | 579 |
| 初中英语 | 1,603 | 81 | 1,467 |
| 高中英语 | 3,677 | 184 | 3,143 |
| 四级常用词 | 3,871 | 194 | 3,332 |
| 六级常用词 | 5,407 | 271 | 4,158 |
| 英语专四 | 4,340 | 217 | 2,559 |
| 英语专八 | 12,410 | 621 | 6,193 |
| PET 备考词汇 | 2,547 | 128 | 2,541 |
| 牛津常用词 | 3,461 | 174 | 2,879 |

各词库合计收录 52,470 项。表中「Word Atlas」指英美两种口音均使用该来源的词条数。词表由项目整理，供备考练习使用。

</details>

[完整词表 CSV](data/听写词库.csv) · [英美音轨清单](data/音轨清单.csv) · [数据处理与检查](data/README.md)

## 查词和导入自己的词库

在[词典](https://vocatape.com/latest#dictionary/library)查英文单词和短语，也可以按中文释义搜索练习词库。按 `/` 聚焦搜索框，用上下键选词，按回车打开词条。点英音或美音对比发音，点「听写这个词」单独试练。试练不会替换正在练习的分组。支持拼写的词条也能加入错词本。

- 在桌面左栏或手机「A–Z 词目」按字母翻页，点页码可以直接跳页。选择词库后也能逐词浏览，不会改变听写分组或学习进度。
- 15,110 个内置词条均有英美发音。7,298 个收录词光图文，另外 7,812 个收录 [VocaTape 自编词典](data/vocatape/)。每个义项都配有双语例句和搭配。例如查 [used](https://vocatape.com/latest#dictionary/used)，可以分别学习 used to、be used to 和 get used to。自编词典使用 AI 辅助编写与复核，尚未逐条人工审定。
- 词典默认浏览「全部词条」，合并 764,899 个 ECDICT 词头后，去重共 765,026 项。内置词库的 15,110 项均有英美音标。其余词条中，203,077 项沿用原标音，175,490 项补了自动生成的双音标，另有 38,983 个短语按组成词补了双音标。页面会标出自动生成的内容。未通过筛选的缺项暂时留空。
- 试试 [lead pipe](https://vocatape.com/latest#dictionary/lead%20pipe) 和 [lead role](https://vocatape.com/latest#dictionary/lead%20role)，前者指铅管，后者指主角。组合音标会按释义区分部分多音词，并处理常见弱读。网页版优先播放通过自动筛查的 Kokoro 发音。合成结果仍可能有误，尤其是专名和多音词。
- 选择「内置词库」可浏览 15,110 个内置词条。选择「图文词典」可浏览词光和 VocaTape 的配图词条。试读 [attic](https://vocatape.com/latest#dictionary/attic) 或 [washing machine](https://vocatape.com/latest#dictionary/washing%20machine)。

在听写结果、分组总结和错词本中点词条可以查词。同一页面内暂时离开听写，计时会暂停。通过「继续练习」或「返回练习」可接着输入。刷新页面仅恢复已提交的进度。

1. 点首页「我的词库」旁的「导入词库」。可以粘贴每行一个英文词或词组，也可以上传 UTF-8 的 CSV、TSV 或 TXT 文件。一次最多 2,000 项。
2. 需要指定释义时，可用 [CSV 模板](https://vocatape.com/vocatape-template.csv)，也可复制 [AI 制表提示词](https://vocatape.com/vocatape-prompt.txt)，把学习材料附在末尾。模板列依次为英文、中文释义、词性、英音音标、美音音标。建议核对生成的释义和音标。
3. 预览时自动查找遗漏的释义、去重，并列出内置词库以外的词。未查到的词可补上中文释义。确认后每组最多 20 项，可在「自建」中找到。已登录时，词库随学习记录加密同步，也包含在进度备份中。

网页版按英文首字母加载扩展词典，按需加载插图、例句和搭配。完整离线版内置全部词典索引和图文。查询在本地完成。自建词库命中内置词条时复用原音频，其他词条和错词本共用扩展词典发音。

网页版有 740,760 个扩展词条提供至少一种口音，其中 704,967 个同时提供英音和美音。播放器通过 [Cloudflare R2 和 CDN](SOURCES.md#扩展词典发音) 按需读取选定口音的片段，浏览器允许缓存时可离线重播。查询发音时只请求索引和音频分包，不在请求中发送单词原文。未收录、等待复听、网络不可用且未缓存或浏览器不支持 Ogg/Opus 播放时，使用设备英语语音。选择指定口音后不会自动切换到另一口音。

## 离线练习与进度

| 方式 | 适用场景 | 保存进度 |
| --- | --- | --- |
| [网页版](https://vocatape.com/) | 手机或电脑直接练习，发音随使用缓存 | 自动保存到当前浏览器，可通过邮箱登录跨设备合并 |
| [独立 HTML](https://github.com/juju-w/vocatape/releases/latest/download/VocaTape.html) | 包含图文词典和内置词库的全部预制音频。扩展词条使用设备语音。随插图更新，文件大小以下载时为准。下载后用桌面浏览器打开 | 保存在本机，可导入导出备份 |

要把 VocaTape **添加到 iPhone 主屏幕**，用 Safari 打开 [VocaTape 最新版](https://vocatape.com/latest)，点「分享 → 添加到主屏幕」。如果菜单里没看到该选项，先展开「查看更多」。更换图标时，请先从旧图标进入「练习设置 → 导出进度」，确认新入口能看到学习记录后再移除旧图标。

**邮箱登录**在网页右上角点「登录」，输入邮箱，填写收到的 6 位验证码。首次验证自动注册并合并当前访客进度和错词。每台设备单独保持登录，打开网页或练习时成功同步，登录有效期就会从这次使用起延长至 90 天。换设备时用同一邮箱重新获取验证码。验证码 10 分钟内有效，每次只能用一次。邮件由 Resend 发送，详见[登录和数据说明](backend/邮箱登录.md)。

**跨设备同步**会合并作答、分组和错词记录。断网时可以继续练习，联网后重新打开页面，或点「账号 → 立即同步」。口音、音量和主题保存在各设备上。首次登录新设备会恢复历史，之后只传输新增的记录。退出账号前请确认页面显示「已同步」。

**从旧网址或离线版迁移**时，先在原页面点「练习设置 → 导出进度」，再到新页面点「合并备份」选择 JSON 文件。重复记录会自动去重。浏览器会为不同域名、不同本地路径分别存储记录，移动离线文件或清理浏览器数据前建议先备份。

## 在本地运行

使用 Node.js 24 和 npm。仓库包含内置词库的发音文件，首次下载较大。扩展音频单独托管，正式站以外的域名需自行配置跨域读取或使用设备英语语音。

```sh
git clone --depth 1 https://github.com/juju-w/vocatape.git
cd vocatape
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

[GitHub Actions](.github/workflows/ci.yml) 运行测试、构建、词表一致性检查与 Worker 打包检查。仅原仓库 `main` 的推送会部署到线上站点，版本标签触发[离线版发布](https://github.com/juju-w/vocatape/releases)。如需在自己的仓库自动部署，请同步调整工作流的仓库和 Worker 名称，并配置自己的账户变量与部署密钥。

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

内置词库的英美两种口音均使用预先合成的音频。7,297 个词条使用 Word Atlas，另 7,813 个使用 Kokoro。自动模式先选英音。网页按词加载，同一请求返回两种口音，预取后续题目。

[Colab 发音对照实验](experiments/voice-pilot.ipynb) 用 12 个词条比较英美音候选与原录音。实验结果不会自动写入站点。笔记本尚未在 GPU 上完成验收。

</details>

## 鸣谢

特别感谢 [词光 · Word Atlas](https://github.com/designfuchen/word-atlas) 的贡献者开放学习素材。VocaTape 的雅思综合词库基于词光的 7,298 个词条整理，沿用部分释义、音标、分级与主题分类。7,297 个词条使用词光的英美合成发音，7,298 个词条收录词光的插图、双语释义、例句与译文、常用搭配和学习提示。可以打开 [library](https://vocatape.com/latest#dictionary/library) 查看示例。

**[Word Atlas contributors](https://github.com/designfuchen/word-atlas/blob/c54bb96e427c369169a9c92c592d170c97951506/CONTENT_LICENSE.md) — [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**。本项目对词条做了筛选、校订、重排和分包，插图沿用原 WebP 缩略图。上游内容由 AI 生成，未经逐条人工审校。详见[授权副本](licenses/Word-Atlas.md)与[图文词典处理说明](SOURCES.md#词光图文词典)。

## 来源与许可

[VocaTape 自编词典](data/vocatape/) 的文本与配图独立存放。项目使用 Qwen-Image 2.1 生成插图、Terra 按义项筛选，发音采用 Kokoro。独立的 [VocaTape Dictionary](https://github.com/juju-w/vocatape-dictionary) 提供 [JSON、CSV、网页资源和源数据包](https://github.com/juju-w/vocatape-dictionary/releases/latest)。词典内容采用 [CC BY 4.0](https://github.com/juju-w/vocatape-dictionary/blob/main/CONTENT_LICENSE.md)，独立仓库的工具代码采用 [MIT](https://github.com/juju-w/vocatape-dictionary/blob/main/LICENSE)。各项上游授权和改动见 [SOURCES.md](SOURCES.md)。

- [词光 · Word Atlas](licenses/Word-Atlas.md) 的内容署名和使用范围见上方[鸣谢](#鸣谢)。
- [ECDICT — MIT](licenses/ECDICT.txt) 提供词库标签和部分释义。[mikigo/english-chinese-words — Apache 2.0](licenses/english-chinese-words.txt) 用于小学与专四专八词头分类。
- 旧版真人录音的[作者及许可](src/recordings.json)保留供查阅。词表经过整理和改编，PET 为对照练习集，牛津常用词按 ECDICT 标签筛选。各版本和使用范围见 [SOURCES.md](SOURCES.md)。

词库、录音、字体和依赖分别保留原有许可。详见[完整来源与改动说明](SOURCES.md)、[许可文件](licenses/)及[逐条录音署名](src/recordings.json)。

## 反馈问题

欢迎通过 [GitHub Issues](https://github.com/juju-w/vocatape/issues) 提交反馈。遇到发音或释义问题，请附上词库、组号、英文词条和所选口音。遇到界面问题，请注明设备和浏览器。请勿上传邮箱验证码、进度备份或部署密钥。
