# 协作入口

## 工作室协作

Hubery Music 是 HuberyYang Studio 的主题项目，归产品研发部管理，定位为音乐产品与技术展示。自 2026-12-25 起，全部协作均按工作室现行制度执行，包括日常维护和局部修复。

每次开工从本机[全局接续索引](/Users/hubery/.codex/project-memories/README.md)的 `influence-ops` 项进入总部，核对项目登记、当前决定和本次授权。按任务查阅 W03 原创实验、W10 开源与推广、W11 站点与搜索或 W18 产品化。日常工作在本工程完成，涉及共同决定或跨工程交接时按总部规范登记和验收。

对外展示限公开产品功能与链接。音源、账号和版权素材不随交接转移。推送、部署、对外发布和承诺均须核对本次授权。

## 工程接续

接续工作时先读[进度与交接](progress.md)，用 `git status -sb` 和 `git log -1 --oneline` 核对当前分支、工作区和最近提交。需求、设计和技术方案确认后，在本目录补充对应文档并更新索引。

## 回顾旧版

以下路径相对同级仓库 `music-preview` 的本地提交 `438f071`。该提交包含未上线的公开曲库适配，不能据此判断旧站已迁移。

| 评审问题 | 参考位置 |
| --- | --- |
| 旧版如何组织播放、切歌和键盘操作？ | 从 `src/pages/Home.vue` 查看 `initPlayer.ts`、`initPlayList.ts`、`initKeyDown.ts` 和 `src/store/player.ts`。 |
| 如何避免分页漏掉首曲、为获取时长预读全部音频？ | 对照 `src/pages/publicMusic.ts` 和 `tests/public-music.test.mjs`，检查加载和异常场景。 |
| 如果保留旧收藏，如何区分同名歌曲？ | 查看 `publicMusic.ts` 中按原对象键匹配、保留未匹配记录和原始收藏的处理。 |

## 接入统一资源服务

统一使用 `qiniu-service`，不沿用 `music-preview-node` 的文件列表或签名接口。接入前按同级仓库的 `.docs/README.md` 核对最新契约。

- **曲库与播放**　查 `.docs/p2-catalog.md` 和 `src/music/routes.ts`。公开曲库只返回已发布歌曲。列表入口为 `GET /public/v1/music/tracks`，详情和下载地址按曲目 ID 查询。浏览器使用服务返回的 CDN 地址加载音频、封面和歌词。
- **上传与发布**　若确定支持上传，先查 `.docs/p3-files.md`，明确谁能上传、如何鉴权和何时发布。现有音乐写入属于内部维护能力，前端不得持有七牛密钥或内部令牌。上传成功不会自动加入公开曲库。
- **上线与迁移**　查 `.docs/p5-public.md`，单独核对新站代理、CDN 访问和旧站依赖。旧版的本地测试不能替代新站验收。
