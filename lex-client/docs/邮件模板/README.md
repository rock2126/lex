# LEX 客户 Web 与 H5邮件模板

[LEX 模板](lex/) 按 `template-zh`、`template-en`、`template-id`、`template-th` 和 `template-vn` 分目录。每个场景分别维护 HTML。修改前对照同一场景的其他语言，保留后台替换变量。

1. 从[品牌图片目录](不同平台图片替换/README.md)核对页头与标识。公共社交图标在 [public/img/email-template](../../public/img/email-template/)。
2. 模板通过绝对 URL 加载图片。检查目标站点是否提供 `/platform/lex/img/email-template/` 和 `/img/email-template/`。如果素材直接挂载在 `/platform/`，先核对路径差异，不能假定多一层 `lex/` 仍可访问。
3. 按站点核对风险披露、联系和退订链接。离线预览各个语言版本，确认变量、换行和图片替代文字。模板目录用于维护源文件，实际发送内容还需核对邮件服务的模板配置。
