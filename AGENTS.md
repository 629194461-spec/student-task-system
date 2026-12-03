# 用户确认的发布限制（2026-12-02）

萌宠 Cocos 动画实验已暂停。摸摸、喂食、玩耍保持静态宠物与文字反馈；原有互动 API、食物扣除和经验奖励继续使用。

除非用户之后明确要求恢复，不得重新启用动画调用/预览入口，不得提交、上传或发布以下本地资料到测试或生产：

- `animation/`
- `student/pet-animation.js`
- `student/petting-cocos/`
- `tests/cocos-petting-ui-check.cjs`
- `output/` 中的生成草稿

源码在本地保留。`.gitignore` 防止误提交，`.dockerignore` 防止进入镜像，`.deployignore` 用于上传归档。

发布时必须将 `.deployignore` 应用于同步步骤。当前全局 `student-task-deploy` 技能脚本的 tar 命令尚不读取此文件，不得直接使用它同步本工作目录。按该技能的手工流程执行时，代码同步的本地 tar 命令必须加入 `--exclude-from=.deployignore`（从项目根目录执行），并先检查归档列表中不存在上述路径。其余备份、验证、重启和健康检查仍遵循部署技能。

不要删除本地动画草稿。不要为了让旧的动画预览测试通过而重新打开动画入口；现行界面回归应验证没有动画资源请求和 iframe，所有互动只显示文字。
