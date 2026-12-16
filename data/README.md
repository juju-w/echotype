# EchoType 词库与发音

[真人和合成音对照试听](英美发音试听.html) · [完整词表](听写词库.csv) · [音轨清单](音轨清单.csv) · [转写差异](转写差异.csv)

当前版本有 12 套词库、15,110 条独立拼写、30,220 条英美音轨。上游固定版本、改动、许可和署名请查阅 **[SOURCES.md](../SOURCES.md)**。CSV 使用带 BOM 的 UTF-8，词表按词库分别列出共享条目，音轨按英文和口音列出。历史试听页只含初版的 47 组示例，历史转写差异也只针对初版的 1,520 条音轨。

## 雅思听力选词

参考 [IELTS 官方听力说明](https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-listening) 中的日常生活、教育培训和学术内容，以及[样题](https://ielts.org/cdn/Sample-tests/ielts-listening-sample-tasks-2023.pdf)中的表单、地图和笔记填空等任务。选取可独立听写的单词与常用搭配，按具体场景编写中文释义。未收录官方试题或音频。这里的组号、难度和出现顺序均不代表官方考频。

| 练习内容 | 单词 | 词组 | 合计 |
|---|---:|---:|---:|
| 原第 01–12 组 | 215 | 25 | 240 |
| 新第 13–30 组 | 180 | 180 | 360 |
| 全部雅思听力 | 395 | 205 | 600 |

默认练习按难度和是否为词组分层，用固定种子打乱后分组。新增的每组 10 个单词和 10 个词组。场景专项复用同一批词条，独立记录进度。新场景包括以下内容。

| 范围 | 场景 |
|---|---|
| 生活与预订 | 个人信息、酒店预订、租约与设施、银行与缴费、看诊与病史、餐饮与忌口 |
| 交通与社区 | 火车与巴士、机场与行李、社区与活动、地图与路线 |
| 学习与工作 | 图书借阅、选课与入学、课堂与作业、调研与统计、入职与排班 |
| 学术讲座 | 动物与栖息地、能源与气候、考古与历史 |

### 为什么单独编写词组

用 [ECDICT](https://github.com/skywind3000/ECDICT) 做覆盖率检查。对本批雅思听力的英文转小写后按完整词条比对，不做拆词或词形还原。词典版本指纹和早期抽样见[原始抽样记录](../vocab-audit.json)，下表以扩充后的 600 条为分母。

| 对照来源 | 单词命中 | 词组命中 |
|---|---:|---:|
| 仅带 ielts 标签的 5,040 条 | 284 / 395 | 0 / 205 |
| 全库 770,611 行 | 395 / 395 | 142 / 205 |

仅靠词典标签会漏掉大量日常表达。这里用它检查覆盖情况，搭配和释义按场景另行整理。比如听到 dietary requirements，需要练习整个表达和复数词尾。

## 数据处理与检查

- 初版 760 项含早期精选的 502 项 Word Atlas、78 项另作编校和 180 项词组。其后用 [import_atlas.py](../scripts/import_atlas.py) 加入综合词表，再用 [import_exams.py](../scripts/import_exams.py) 按固定的原始文件提取补充词库。导入脚本用于构建一次性快照。正常运行和持续集成直接使用 Git 内的数据和音频包。
- [lexical-sources.json](lexical-sources.json) 的 atlas、edited、composed 分别表示参考 Word Atlas、基础编校和基础组合词组。ecdict 和 supplement 是新增词条中精简释义和项目编校两类，补充词头分类另见[来源表](../SOURCES.md)。自动音标使用英美发音引擎输出的音素进行格式化，未逐词人工校音。
- [human_audio.py](../scripts/human_audio.py) 在本机校验原件、镜像、许可、口音和署名后处理录音。[audio-exclusions.json](audio-exclusions.json) 记录已排除的样本。合成语音例外见[音色记录](voice-exceptions.json)、[读音覆盖](../scripts/pronunciation.json)。
- 运行 `node scripts/freeze.mjs` 前先审查词条与真人录音的变更。该脚本会沿用既有顺序，追加新分组。通过 `node scripts/export_words.mjs` 生成词表，再用装有 numpy、soundfile 的 Python 运行 `python scripts/audit_tracks.py` 导出音轨清单，检查完整性、重复、时长、峰值和有效音量。
- 本版 30,220 条音轨均已解码，时长 0.56–2.88 秒。真人录音 7,468 条，英音 2,442 条，美音 5,026 条。395 个词有双口音真人录音。基础集曾用 faster-whisper base 转写，105 项差异留作[抽听参考](转写差异.csv)。同音词和英美异拼会引起差异。未做扩展版全量转写或人工听审，解码检查不能证明读音准确。
