# 五大棍棋 - Gitee Pages 部署指南

## 一、准备工作

### 1. 注册 Gitee 账号
1. 访问 [Gitee 官网](https://gitee.com/)
2. 点击右上角"注册"按钮
3. 使用手机号或邮箱注册账号
4. 完成实名认证（可选，但建议完成）

### 2. 安装 Git
如果还没有安装 Git，请先下载安装：
- Windows: [Git for Windows](https://git-scm.com/download/win)
- Mac: `brew install git`
- Linux: `sudo apt-get install git`

## 二、创建 Gitee 仓库

### 方法 1：网页创建（推荐新手）

1. 登录 Gitee 账号
2. 点击右上角"+"号 → "新建仓库"
3. 填写仓库信息：
   - **仓库名称**：`wudagun`（或您喜欢的名字）
   - **仓库介绍**：五大棍棋 - 山东潍坊传统棋类游戏
   - **可见性**：选择"开源"（必须开源才能使用 Pages）
   - **初始化仓库**：勾选"使用Readme文件初始化"
4. 点击"创建"

### 方法 2：命令行创建

```bash
# 在本地项目目录中初始化 Git
cd d:\code\trae\sdc2
git init

# 添加所有文件
git add .

# 提交
git commit -m "初始版本：五大棍棋网页版"

# 在 Gitee 上创建仓库后，关联远程仓库
git remote add origin https://gitee.com/你的用户名/wudagun.git

# 推送到 Gitee
git push -u origin master
```

## 三、上传代码到 Gitee

### 步骤 1：初始化本地仓库（如果还没做）

打开 PowerShell 或 CMD，进入项目目录：

```powershell
cd d:\code\trae\sdc2

# 初始化 Git 仓库
git init
```

### 步骤 2：创建 .gitignore 文件

创建 `.gitignore` 文件，排除不需要上传的文件：

```bash
# 创建 .gitignore
@"
# 备份文件
*.tar.gz
*.zip

# 文档（可选，如果想一起部署可以删除这行）
*.md

# 微信小程序项目（不需要部署到网页版）
wudagun-miniapp/

# IDE 配置
.vscode/
.idea/

# 系统文件
.DS_Store
Thumbs.db
"@ | Out-File -FilePath .gitignore -Encoding UTF8
```

### 步骤 3：添加文件并提交

```powershell
# 添加所有文件
git add .

# 提交
git commit -m "五大棍棋网页版 v1.0 - 支持本地对战和在线对战"
```

### 步骤 4：关联 Gitee 仓库并推送

```powershell
# 关联远程仓库（替换为你的 Gitee 用户名）
git remote add origin https://gitee.com/你的用户名/wudagun.git

# 推送到 Gitee
git push -u origin master
```

如果提示输入用户名密码：
- 用户名：您的 Gitee 账号
- 密码：您的 Gitee 密码

或者使用 SSH 方式（推荐）：
```powershell
# 生成 SSH 密钥
ssh-keygen -t rsa -C "你的邮箱@example.com"

# 复制公钥到 Gitee 设置 → SSH 公钥
cat ~/.ssh/id_rsa.pub

# 使用 SSH 地址推送
git remote set-url origin git@gitee.com:你的用户名/wudagun.git
git push -u origin master
```

## 四、开启 Gitee Pages

### 步骤 1：进入仓库设置

1. 在 Gitee 上打开您的仓库
2. 点击顶部菜单的"服务"
3. 选择"Gitee Pages"

### 步骤 2：配置 Pages

1. **部署分支**：选择 `master`（或 `main`）
2. **部署目录**：选择 `/`（根目录）
3. **强制使用 HTTPS**：建议勾选
4. 点击"启动"按钮

### 步骤 3：等待部署完成

- 首次部署可能需要 1-5 分钟
- 部署成功后，会显示访问链接，例如：
  ```
  https://你的用户名.gitee.io/wudagun
  ```

## 五、更新部署

当代码有更新时，重新部署：

```powershell
cd d:\code\trae\sdc2

# 添加修改的文件
git add .

# 提交
git commit -m "更新说明：添加在线对战功能"

# 推送
git push origin master

# 重新部署 Pages（在 Gitee 网页上点击"更新"按钮）
```

## 六、目录结构说明

部署到 Gitee Pages 的文件结构：

```
wudagun/                    # Gitee 仓库根目录
├── index.html              # 首页（本地对战）
├── online.html             # 在线对战页面
├── game.js                 # 本地游戏逻辑
├── online-game.js          # 在线游戏逻辑
├── webrtc.js               # WebRTC 连接模块
├── style.css               # 样式文件
├── 关公.png                # 图片资源
├── 秦琼.png                # 图片资源
└── .gitignore              # Git 忽略配置
```

**注意**：不需要上传的文件：
- `wudagun-miniapp/`（微信小程序项目）
- `*.md`（文档文件，可选）
- `*.tar.gz`（备份文件）

## 七、测试部署

### 1. 本地测试

在部署前，先在本地测试：

```powershell
# 使用 Python 启动本地服务器
cd d:\code\trae\sdc2
python -m http.server 8000

# 或者使用 Node.js
npx serve .

# 然后访问 http://localhost:8000
```

### 2. 部署后测试

1. 访问 Gitee Pages 链接
2. 测试本地对战功能
3. 测试在线对战功能（需要两台设备或浏览器标签页）

## 八、常见问题

### Q1: 页面显示 404
- 检查文件是否已上传到 Gitee
- 检查 Gitee Pages 是否已开启
- 检查访问路径是否正确

### Q2: WebRTC 连接失败
- 确保使用 HTTPS（Gitee Pages 默认支持）
- 检查浏览器是否支持 WebRTC
- 部分网络环境可能需要 TURN 服务器

### Q3: 图片加载失败
- 检查图片文件名是否正确（区分大小写）
- 检查图片是否已上传到 Gitee
- 检查图片路径是否正确

### Q4: 样式错乱
- 清除浏览器缓存
- 检查 CSS 文件是否正确加载
- 检查浏览器控制台是否有错误

## 九、自定义域名（可选）

### 绑定自己的域名

1. 在 Gitee Pages 设置中，点击"自定义域名"
2. 输入您的域名，例如：`wudagun.yourdomain.com`
3. 在您的域名 DNS 中添加 CNAME 记录：
   - 主机记录：`wudagun`
   - 记录类型：`CNAME`
   - 记录值：`你的用户名.gitee.io`
4. 等待 DNS 生效（通常几分钟到几小时）

**注意**：使用自定义域名可能需要备案。

## 十、快速部署脚本

创建 `deploy.ps1` 脚本，一键部署：

```powershell
# deploy.ps1
Write-Host "开始部署五大棍棋到 Gitee Pages..." -ForegroundColor Green

# 检查 Git
if (!(Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host "错误：未安装 Git" -ForegroundColor Red
    exit 1
}

# 进入项目目录
$projectPath = "d:\code\trae\sdc2"
Set-Location $projectPath

# 检查 Git 仓库
if (!(Test-Path .git)) {
    Write-Host "初始化 Git 仓库..." -ForegroundColor Yellow
    git init
}

# 添加文件
Write-Host "添加文件..." -ForegroundColor Yellow
git add .

# 提交
$commitMessage = Read-Host "输入提交信息（直接回车使用默认）"
if ([string]::IsNullOrWhiteSpace($commitMessage)) {
    $commitMessage = "更新：$(Get-Date -Format 'yyyy-MM-dd HH:mm')"
}
git commit -m "$commitMessage"

# 检查远程仓库
$remote = git remote -v
if ([string]::IsNullOrWhiteSpace($remote)) {
    $repoUrl = Read-Host "输入 Gitee 仓库地址"
    git remote add origin $repoUrl
}

# 推送
Write-Host "推送到 Gitee..." -ForegroundColor Yellow
git push origin master

Write-Host "部署完成！请访问 Gitee Pages 查看效果。" -ForegroundColor Green
Write-Host "Gitee Pages 地址：https://你的用户名.gitee.io/wudagun" -ForegroundColor Cyan

pause
```

使用方法：
```powershell
# 右键点击 deploy.ps1，选择"使用 PowerShell 运行"
# 或者在 PowerShell 中执行：
.\deploy.ps1
```

## 十一、下一步

部署成功后，您可以：

1. **分享给朋友**：将 Gitee Pages 链接分享给朋友测试
2. **优化体验**：根据反馈优化游戏
3. **添加功能**：如音效、动画、排行榜等
4. **推广宣传**：在社交媒体分享您的游戏

祝您部署顺利！🎉
