# VocaTape 自编词典

这是一套面向中文学习者的英汉学习词条。VocaTape 项目整理了 7,812 个词头的常见义项，按具体用法编写中英文释义、双语例句、搭配和学习提示。比如 [used](https://vocatape.com/latest#dictionary/used) 的“二手的”、used to、be used to 和 get used to 各有自己的语境。

全库收录 17,673 个义项、25,485 组双语例句和 33,297 组搭配。4,537 个词头包含多个义项，其中 1,828 个涉及多种词性。

## 内容与署名

- **文本编校**由 VocaTape 项目完成，使用 Sol 辅助起草、交叉校对和整条验收。首批 2,000 词在原有四轮基础上逐条复审，后续 5,712 词和最早的 100 个试验词按五轮流程编写。退修后重新验收。模型可能有共同盲点，仍需人工校订。
- **词头与分类**沿用项目内置词表，词形核对参考 [ECDICT](https://github.com/skywind3000/ECDICT)（[MIT 许可](../../licenses/ECDICT.txt)）。上游词表及个别释义的参考资料见[完整来源](../../SOURCES.md)。
- **图像和音频**独立管理。本目录仅收录文本与校验清单。词光图文另行署名，见[词光授权说明](../../licenses/Word-Atlas.md)。后续配图可通过稳定词条 ID 关联，并另记作者、原始链接和许可。

自编文本尚未选定单独的开放许可。上游素材保留各自的许可。欢迎通过 [GitHub Issues](https://github.com/juju-w/vocatape/issues) 反馈词头、具体义项、原句和建议改法。

## 数据结构

[entries.jsonl](entries.jsonl) 每行一个词条，采用 UTF-8 编码。顺序沿用编校批次，不代表难度或考频。

| 字段 | 用途 |
| --- | --- |
| `id`、`headword`、`pack` | 对应词库、进度和既有音频的稳定标识、原始词头与分包编号 |
| `display`、`tip` | 规范写法和中文学习提示 |
| `senses[]` | 每义独立记录词性 `pos`、中文义 `zh`、英文定义 `en`，可选 `display` 标示短语或特定词形 |
| `senses[].ex` | 双语例句，可选 `form` 标注实际出现的词形 |
| `senses[].col` | 每组搭配的英文和中文以全角竖线分隔 |
| `practice` | 值为 `reference` 时保留检索和历史记录，新建随机练习跳过该项 |

主释义有两组双语例句和三组搭配，各补充义项另配一例一搭。[manifest.json](manifest.json) 记录各批验收正文的 SHA-256 摘要、完整文件校验值、词形和统计。

## 离线校验与构建

在项目根目录执行 `node scripts/verify-sol.mjs` 可检查正文摘要、词形、例句与译文去重、义项数量和词表覆盖范围。运行 `npm run dictionary` 将校验过的文本分包到 `public/dictionary/`。开发、测试和构建时均自动执行，不需要模型密钥。
