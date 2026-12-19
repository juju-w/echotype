# VocaTape 数据来源、署名与许可

[返回首页](README.md) · [按词库查词](data/听写词库.csv) · [按音轨查来源和 SHA-256](data/音轨清单.csv) · [真人逐条署名](src/recordings.json) · [上游文件指纹](data/source-files.json) · [许可原文](licenses/)

本仓库包含多种授权的内容。再分发时请随相关内容保留原作者、来源链接、许可和改动说明。上游代码许可和内容许可可能不同。网页与离线版都可在「练习设置 → 鸣谢与数据来源」查阅署名。下列练习集由本项目整理，考试机构、教材出版社和录音者未为本产品背书。

## 词库从哪里来

词库归属和词条内容分开追踪。同一个英文在多套书中复用同一条释义、音标和音轨。可在 [books.txt](src/books.txt) 按标题查看归属，`@编号` 指向已收录的共享条目。[lexical-sources.json](data/lexical-sources.json) 按小写拼写记录词条处理路径，导出的 CSV 按词库分别列出。[source-files.json](data/source-files.json) 给出固定提交、实际读取的上游文件路径及其 SHA-256。

| 练习集 | 选词依据 | 处理方式 |
|---|---|---|
| 雅思听力核心词 | VocaTape 自编场景与搭配，[方法和参考材料](data/README.md) | 2,000 项含 265 个词组。第 31–100 组从本项目已有词条选编，复用原录音及署名，另有[场景释义校订](data/listening-glosses.json)。未收录考试真题、试题音频或试卷 |
| 雅思学术词汇（已下架） | 项目自选，部分内容来自 Word Atlas | 80 项均已收录于其他词库。保留原编号，供旧备份和音频索引使用 |
| 雅思综合词汇 | [Word Atlas 词表](https://github.com/designfuchen/word-atlas/blob/c54bb96e427c369169a9c92c592d170c97951506/data/word-atlas.json) | 7,298 项，按主题和难度重组。516 项复用此前的词条，统一部分拼写并选取释义 |
| 雅思考试词汇、初中、高中、四级、六级 | [skywind3000/ECDICT](https://github.com/skywind3000/ECDICT/tree/39cfb9672c0906b63569e0453c2e6abfb9ab182a) 的 ielts、zk、gk、cet4、cet6 标签 | 对词头去重，精简释义、统一词性标记。四级保留早期自编的 80 项并集，含 22 项补充词 |
| 牛津常用词 | 同一版本 ECDICT 的 oxford 字段 | 3,461 项，按该字段筛选，不能等同 Oxford 3000 或 Oxford 5000。未复制牛津出版社词典内容 |
| 小学英语 | [mikigo/english-chinese-words 的人教版小学分类](https://github.com/mikigo/english-chinese-words/tree/1dc3ea383c11f8d2862233a745ba48018c65f573/books/人教版小学) | 三至六年级上下册共 8 个文件的词头。校正末尾句号、补齐短语占位符、统一拼写并去重 |
| 英语专四、专八 | 同仓库的[专四](https://github.com/mikigo/english-chinese-words/tree/1dc3ea383c11f8d2862233a745ba48018c65f573/books/专四)与[专八](https://github.com/mikigo/english-chinese-words/tree/1dc3ea383c11f8d2862233a745ba48018c65f573/books/专八) | 每级合并「核心词汇」和「真题高频词」两个文件的英文词头，规范化去重。未导入其例句、释义、插图或音频 |
| PET 备考词汇 | [Cambridge B1 Preliminary and Preliminary for Schools Vocabulary List，2025 年 8 月](https://www.cambridgeenglish.org/Images/506887-b1-preliminary-vocabulary-list.pdf) | 仅作词头对照。取本项目已有 A1–B2 条目中与可识别单词匹配的 2,547 项，重新分组。没有收录原 PDF、释义、例句和原编排，非完整大纲 |

### 上游授权与改动

- **Word Atlas contributors — CC BY 4.0**。[上游内容授权](https://github.com/designfuchen/word-atlas/blob/c54bb96e427c369169a9c92c592d170c97951506/CONTENT_LICENSE.md) · [授权副本](licenses/Word-Atlas.md) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。沿用部分释义、音标、难度、分类与已完成的 ElevenLabs 合成录音，筛选、重排、校订并重新封装。原始基础集涉及的 502 项参考早期词表 Git blob `7cafc5684ce61cfd4bf6f413cb033be64acd4a2a`，扩充版固定在 `c54bb96`。上游说明相关内容由 AI 生成，未逐条人工审校。授权范围以原声明为准，不包含声音模型或声音身份。
- **ECDICT · Copyright (c) 2025 Linwei**。[MIT 原文](licenses/ECDICT.txt) · [上游 LICENSE](https://github.com/skywind3000/ECDICT/blob/39cfb9672c0906b63569e0453c2e6abfb9ab182a/LICENSE)。使用 ecdict.csv 的标签、英文词头及部分中文释义。不含整部词典。自动转换后部分释义另行编辑，见[编校表](data/term-edits.json)。
- **mikigo / english-chinese-words**。[Apache License 2.0 原文](licenses/english-chinese-words.txt) · [上游 LICENSE](https://github.com/mikigo/english-chinese-words/blob/1dc3ea383c11f8d2862233a745ba48018c65f573/LICENSE)。仅参考具体文件的英文词头归类，修改如上。第三方教材、试卷或出版物不因开源仓库收录而获得额外授权。
- **Cambridge University Press & Assessment**。上述 PET PDF 保留原版权，不作为开源素材分发。仅对照其中部分词头。对照文件 SHA-256 为 `df5e3c31bb26205c2cfc2e7a94a0171d4f4769d5c1e42a3615fe6aa1b5fdab29`。
- 扩展词条的音标由发音工具生成并格式化，难度按所属词库估算。共享词条优先沿用已有记录。难度服务于分层分组，不代表官方 CEFR 定级或词频。

## 词光图文词典

鸣谢 [词光 · Word Atlas](https://github.com/designfuchen/word-atlas) 提供图文素材。**[Word Atlas contributors](https://github.com/designfuchen/word-atlas/blob/c54bb96e427c369169a9c92c592d170c97951506/CONTENT_LICENSE.md) — [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**。使用同一提交的[词库数据](https://github.com/designfuchen/word-atlas/blob/c54bb96e427c369169a9c92c592d170c97951506/data/word-atlas.json)和[插图缩略图](https://github.com/designfuchen/word-atlas/tree/c54bb96e427c369169a9c92c592d170c97951506/public/atlas/thumb)。保留 7,298 个词条的 13,733 条双语释义、14,596 组例句与译文、24,722 个搭配、学习提示及 7,298 张原始 WebP 缩略图。

按已发布的词头和音频包序号筛选、重排，保留三项连字符变体映射。组合词头 `cheque/check` 对应 `cheque`，标出英美拼法。词头 `March` 先显示月份义，再单列小写 `march` 的行进义与配图。练习词库或自建词库中不同的释义另行标示。上游内容由 AI 生成，未逐条人工审校。

复现时下载[固定版本归档](https://github.com/designfuchen/word-atlas/archive/c54bb96e427c369169a9c92c592d170c97951506.tar.gz)，在项目根目录运行 `python3 scripts/import_dictionary_atlas.py /path/to/word-atlas.tar.gz`。脚本校验词表 SHA-256，将缩略图原始字节编码为数据网址，与词条一起存入 `public/dictionary/atlas-*.json`。网页从本站按需加载，独立 HTML 直接读取内嵌数据。

该版本的[音频脚本](https://github.com/designfuchen/word-atlas/blob/c54bb96e427c369169a9c92c592d170c97951506/scripts/atlas/gen_word_audio.py)默认使用 ElevenLabs `eleven_v4_turbo`、英音 Alicia 和美音 Talia。[文字脚本](https://github.com/designfuchen/word-atlas/blob/c54bb96e427c369169a9c92c592d170c97951506/scripts/atlas/gen_text.py)默认使用 `gpt-6`，[图像脚本](https://github.com/designfuchen/word-atlas/blob/c54bb96e427c369169a9c92c592d170c97951506/scripts/atlas/gen_images.py)默认使用 `gpt-image-2.5-flare`。脚本配置不足以确认每个存量文件的生成版本。本站只复用上游已发布的授权素材，未用其音频克隆音色。

## VocaTape 扩展词典

[VocaTape 自编词典](data/vocatape/) 收录 7,812 个词条。VocaTape 项目的贡献包括义项划分、中英文释义、双语例句、搭配、学习提示和校订。文本保存在 [entries.jsonl](data/vocatape/entries.jsonl)，开发和构建时按音频包编号生成 `public/dictionary/extra-*.json`。独立的 [VocaTape Dictionary](https://github.com/juju-w/vocatape-dictionary) 提供完整源数据与分包下载。该词典的自编文本、项目插图与合成音频在可授权范围内采用 [CC BY 4.0](https://github.com/juju-w/vocatape-dictionary/blob/main/CONTENT_LICENSE.md)，署名 **VocaTape Dictionary contributors**。复用时附上来源和许可链接并注明修改。词光图文、词光发音和基础词典分别沿用各自来源与许可。

- 词头、原始编号和选词线索来自[内置词表](src/books.txt)和[词汇索引](src/lexicon.json)，上游词库见本页开头。词形核对参考 [ECDICT 固定版本](https://github.com/skywind3000/ECDICT/tree/39cfb9672c0906b63569e0453c2e6abfb9ab182a)，遵循 [MIT 许可](licenses/ECDICT.txt)。dioxide 的义项范围另参考 [Collins](https://www.collinsdictionary.com/dictionary/english/dioxide)，释义与例句另写。
- 前 2,000 词的四轮稿件另经 Sol 逐条复审和退修。随后 5,712 词及最早的 100 个试验词使用 gpt-6.2-sol 分别完成主稿、主稿校对、补义、补义校对、整条验收。100 个试验词已重新编写，保留原有音频编号。早期试稿不参与构建。
- 验收只作判断，退修后以新请求重验。程序核对词形、重复例句和译文、词条覆盖率及已验收正文的摘要。各次审核可能存在共同盲点，未经逐条人工审定。

`headword` 保留内置索引，`display` 表示显示词头、短语或变体。主释义配两例三搭，补充义项各配一例一搭。各义项独立保存中英释义、双语例句和搭配。分包顶部保留两例两搭供旧版读取。词形和短语按实际语境处理，例如 take your shoes off 对应 take something off。少见拼法和有歧义的题目见[仅供查阅的词条](data/sol-reference.json)，新建分层随机练习会跳过，旧记录与音频编号保留。Cance 依据 ECDICT 的人名标注和 [Filae 姓氏资料](https://www.filae.com/nom-de-famille/CANCE.html) 处理。词条内容不代表上游词库或模型提供方的审核意见。

### VocaTape 自编词条的配图

- 插画风格提示参考[词光的插画脚本](https://github.com/designfuchen/word-atlas/tree/c54bb96e427c369169a9c92c592d170c97951506/scripts)。根据自编词条的指定义项及例句设计场景，其中 7,577 份由 Terra 辅助编写，147 份沿用项目早期场景稿。此处仅统计候选场景，已收录的图片以[配图清单](data/vocatape/art/manifest.json)为准。
- 使用 [Qwen-Image 2.1 FP8](https://huggingface.co/chatrlabs/Qwen-Image-2.1-Uncensored-Omni-Quantized) 和 [Comfy-Org 编码器与 VAE](https://huggingface.co/Comfy-Org/Qwen-Image-2.1)，在 [ComfyUI](https://github.com/Comfy-Org/ComfyUI) 本地生成 512 × 512 图像，16 步采样。用 [waifu2x-ncnn-vulkan](https://github.com/nihui/waifu2x-ncnn-vulkan) 放大至 1024 × 1024，再用 [sharp](https://sharp.pixelplumbing.com/) 从原图制作 384 × 384 WebP。仓库不含模型文件。
- Terra 对照图像、词头、词性和中英文释义给出分级。仅采用 A 级图像，排除待复核、需重画及未审的图。自动筛选不等于逐张人工校订。网站和离线版使用相同的缩略图，按词条编号关联到具体义项，图片与文本独立分包。

在项目根目录可离线校验和重建分包，不会请求模型或传输学习记录。

```sh
node scripts/verify-sol.mjs
node scripts/import-sol.mjs
npm test
```

## ECDICT 基础词典

[skywind3000 / ECDICT](https://github.com/skywind3000/ECDICT/tree/39cfb9672c0906b63569e0453c2e6abfb9ab182a) 采用 [MIT 许可](licenses/ECDICT.txt)。使用与练习词表相同的 `ecdict.csv`，[输入校验值](data/source-files.json) 固定。执行 `python3 scripts/dictionary.py /path/to/ecdict.csv` 生成 26 份按英文首字母划分的本地索引。筛选有中文释义的词头，规范空白与大小写，合并重复项，每个词头保留原始参考音标和最多六行释义，共 764,899 项。参考音标沿用 ECDICT 的记法。练习词库另有英美音标。两者重叠 14,983 项，按规范化词头合并后可浏览 765,026 项。

### 自动生成的英美参考音标

内置词库的 15,110 项及其音标不变。只在 ECDICT 中出现的 749,916 项里，203,077 项保留原标音。其余 546,839 项中，首轮补入 4,007 个单词及 171,483 个词组的英美参考音标，第二轮再补入 38,983 个短语，332,366 项留空。参考音标在详情页单独标注，按首字母加载，离线 HTML 也包含相同数据。它们不会写回原始词典、用户词库或同步记录。

生成工具为 [eSpeak NG](https://github.com/espeak-ng/espeak-ng) 1.52.0，经 [Phonemizer](https://github.com/bootphon/phonemizer) 调用 en-gb 和 en-us。脚本调整重音位置和部分音标符号。使用 [CMU Pronouncing Dictionary](https://github.com/cmusphinx/cmudict/tree/74790861f652b15e4ac49015a90074ad62a27690) 的词头和美音辅音序列作辅助筛选。感谢 Carnegie Mellon University 和 CMUdict 志愿贡献者，见 [许可和鸣谢原文](licenses/CMUdict.txt)。

筛选时核对原始大小写、词组成分的收录情况、释义中的风险标记及常见异读词，排除符号、过长词组及存在分词异常的结果。美音辅音比对合并部分音素，不能验证元音、重音、英音或词义。通过筛选的条目也可能有错误，尚未逐条人工审校。音标参考与[扩展词典发音](#扩展词典发音)分别筛查。

第二轮只处理此前留空、每个组成词都有标音的 69,319 个短语。[组合规则](scripts/phrase_ipa.py) 优先使用内置词库和首轮收录的两套单词音标。内置数据含 Word Atlas contributors 提供的材料，见上文 [CC BY 4.0 署名和修改说明](licenses/Word-Atlas.md)。只有 ECDICT 单套标音的组成词会单独生成英美读法，核对辅音、元音组数及可识别的重音位置。CMUdict 收录的词另做美音辅音核对。少量高频词和异读词单独校订，抽查时参考了 Cambridge Dictionary 的 [lead](https://dictionary.cambridge.org/pronunciation/english/lead)、[algorithm](https://dictionary.cambridge.org/pronunciation/english/algorithm)、[anhydride](https://dictionary.cambridge.org/pronunciation/english/anhydride) 等发音页。

程序按中文释义和搭配处理部分异读词，根据后续音素和词位调整部分冠词、介词的弱读。第二轮的结果在分片中使用 `{"parts":["英音","美音"]}` 记录，保留首轮的双元素数组。组合结果仅供学习参考，句中重音和连读可能变化。另有 25,433 项未通过组成词核对，3,142 项读音有歧义，1,761 项因缩写、单字母或格式限制暂缓。可选参数 `--audit /tmp/phrase-audit.json` 输出逐项筛选原因。

在 Python 3.12 环境下可用以下命令复现。脚本会核对两个输入文件的 SHA-256。常规构建只读取已提交的 26 个 `ipa-*.json` 分片。

```sh
python3 -m pip install kokoro-onnx==0.6.1 phonemizer==3.6.0 espeakng-loader==0.2.4
curl -fL https://raw.githubusercontent.com/cmusphinx/cmudict/74790861f652b15e4ac49015a90074ad62a27690/cmudict.dict -o /tmp/cmudict.dict
python3 scripts/dictionary_ipa.py /path/to/ecdict.csv /tmp/cmudict.dict
```

## 旧版真人录音存档

v1.4.0 起，线上及独立离线版仅播放合成音。以下 7,468 条真人录音已全部移出音频包，原始署名仅供旧版查阅。

**逐条作者与许可是本说明的组成部分**。在 [recordings.json](src/recordings.json) 按英文和 `gb` 或 `us` 检索。每条包括作者、Commons 文件描述页、许可 URL、上传时间、原件 SHA-1 和成品 SHA-256。部分为 [Lingua Libre](https://lingualibre.org/) 录制。来自 [Wikimedia Commons](https://commons.wikimedia.org/) 的录音按各原件的许可单独分发，经截取首尾静音、滤波、降噪、重采样、音量调整和 MP3 转码。采用相同方式共享许可的录音，改编音轨继续使用对应原许可。

| 单条许可或公有领域标记 | 音轨数 |
|---|---:|
| [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | 3,588 |
| [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | 2,940 |
| [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 532 |
| [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/) | 187 |
| [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) | 181 |
| [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 40 |

其中 67 条直接校验 Commons 原件，7,401 条通过 [Reza2kn / Wiktionary IPA Audio 英语镜像快照](https://huggingface.co/datasets/Reza2kn/wiktionary-ipa-audio-en/tree/6fddef704d13100a74e908872e339ea22a8aaaa6) 获取转码文件。镜像文件记录 `via` 和 `inputSha256`，核对 Commons 文件名、完整转码路径及署名，转码文件和原件的哈希不同。镜像的数据集许可不能替代每条录音的许可。另见[未采用录音及原因](data/audio-exclusions.json)。

## 扩展词典发音

1.9.0 版共筛查 749,916 个扩展词条。704,967 个词条可播放英美两种口音，11,310 个只有英音，24,483 个只有美音，9,156 个暂时只用设备语音。合计 1,445,727 个可播放的词条与口音组合，同音词可能共用同一段音频。

扩展词条的读音由 VocaTape 在本地使用 [Kokoro-82M v1.0](https://huggingface.co/hexgrad/Kokoro-82M) 合成，英音用 bm_fable，美音用 af_bella。短语按整句合成，转换为单声道 Ogg/Opus。词头、释义和参考音标的来源及处理方法见上文。

自动筛查使用 [Wav2Vec2 音素识别](https://huggingface.co/facebook/wav2vec2-lv-60-espeak-cv-ft/tree/ae45363bf3413b374fecd9dc8bc1df0e24c3b7f4) 与 [英文语音识别](https://huggingface.co/facebook/wav2vec2-base-960h/tree/22aad52d435eb6dbaf354bdad9b0da84ce7d6156)，结合 CMUdict、ECDICT、部分短语的语义规则和波形检查。对纠音版本单独筛查。同音词共用片段时，按词头和口音分别决定保留哪些索引。待复听的版本暂不发布，自动筛查仍可能漏掉错误。

网页通过 [发音索引](src/voice-shards.json) 查找音频。浏览器在本机对规范化的英文计算 SHA-256，取前 9 位选取索引分片。每行 24 字节，依次为词头摘要前 8 字节、分包摘要前 8 字节、4 字节偏移、英音和美音各 2 字节的长度，均按大端序读取。长度为零时该口音没有可用音频。[播放器](src/extended-audio.js) 从 audio.vocatape.com 按字节范围读取对应片段，校验响应后单独缓存。独立 HTML 不连接该域名。

## 内置词库合成音频

| 来源 | 线上和离线版音轨数 | 说明 |
|---|---:|---|
| Word Atlas contributors | 14,594 | 上述 CC BY 4.0 成品录音，见[上游音频目录](https://github.com/designfuchen/word-atlas/tree/c54bb96e427c369169a9c92c592d170c97951506/public/atlas/audio) |
| [hexgrad / Kokoro-82M v1.0](https://huggingface.co/hexgrad/Kokoro-82M) | 15,626 | 模型标注 Apache 2.0，项目在本地预生成音频。默认英音 bm_fable、美音 af_bella，例外见[音色记录](data/voice-exceptions.json) |

使用 [导入脚本](scripts/atlas_fallbacks.py) 匹配 7,297 个 Word Atlas 词头，含 air conditioning、part time、first aid 的连字符变体。上游的 cheque/check 为组合词头，本站单独使用 cheque 的 Kokoro 读音。其余词条按整词或整句生成，英美口音各一条。构建会比对旧版音轨摘要，禁止重新打包真人音频。线上和独立离线版共用同一套 MP3。

Kokoro 使用 [kokoro-onnx 模型发布页](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) 的浮点和量化模型。权重与语音向量未打包进网页。下列指纹便于复核本次生成环境。

| 文件 | SHA-256 |
|---|---|
| 浮点模型 | `7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5` |
| int8 模型 | `6e742170d309016e5891a994e1ce1559c702a2ccd0075e67ef7157974f6406cb` |
| voices.bin | `bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d` |

## 代码、工具与界面

听写、答案和错词本的英文拼写使用 [Nunito](https://github.com/googlefonts/nunito) SemiBold 600，字体版本 3.602。Copyright 2014 The Nunito Project Authors。采用 [SIL Open Font License 1.1](licenses/Nunito.txt)。[仓库内的拉丁字形文件](src/fonts/nunito-latin-600.woff2) 取自 [Google Fonts v32](https://fonts.gstatic.com/s/nunito/v32/XRXI3I6Li01BKofiOc5wtlZ2di8HDGUmdTQ3j6zbXWjgeg.woff2)，原样嵌入网页版与离线版的样式表。SHA-256 为 `42e1ff5021da0127487c838d2f712b905447101ae108f51efe15b8cd5907c28a`。

随成品分发的前端依赖保留许可全文，详见 [React](licenses/react.txt)、[React DOM](licenses/react-dom.txt)、[Scheduler](licenses/scheduler.txt)、[Lucide React 和 Feather](licenses/lucide-react.txt)、[js-tokens](licenses/js-tokens.txt)、[loose-envify](licenses/loose-envify.txt)。版本由 [package-lock.json](package-lock.json) 固定。首页磁带图为本项目生成，提示音由 Web Audio 实时生成。

构建与数据处理工具包括 [Vite](https://github.com/vitejs/vite)、[Wrangler](https://github.com/cloudflare/workers-sdk)、[eSpeak NG](https://github.com/espeak-ng/espeak-ng)、[ONNX Runtime](https://github.com/microsoft/onnxruntime)、[lameenc](https://github.com/chrisstaite/lameenc)、[FFmpeg](https://ffmpeg.org/)、[NumPy](https://numpy.org/)、[SciPy](https://scipy.org/)、[SoundFile](https://github.com/bastibe/python-soundfile)、[PyMuPDF](https://github.com/pymupdf/PyMuPDF) 和 [faster-whisper](https://github.com/SYSTRAN/faster-whisper)。这些工具在构建或离线质检时使用，网页运行不必安装。

## 实验环境

[发音对照实验](experiments/voice-pilot.ipynb) 的候选由 [QwenLM / Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) 的 [VoiceDesign 1.7B](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign/tree/5ecdb67327fd37bb2e042aab12ff7391903235d3) 与 [Base 1.7B](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base/tree/fd4b254389122332181a7c3db7f27e918eec64e3) 生成，模型标明 Apache 2.0，推理使用 qwen-tts 0.1.1。两段参考音均由模型生成。现有录音仅用于回放比较。候选与模型均未随生产版分发。
