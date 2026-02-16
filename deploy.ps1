# 五大棍棋 - Gitee Pages 一键部署脚本
# 使用方法：右键点击此文件，选择"使用 PowerShell 运行"

Write-Host "=====================================" -ForegroundColor Cyan
Write-Host "   五大棍棋 - Gitee Pages 部署工具   " -ForegroundColor Cyan
Write-Host "=====================================" -ForegroundColor Cyan
Write-Host ""

# 检查 Git
if (!(Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host "❌ 错误：未安装 Git" -ForegroundColor Red
    Write-Host "请先下载安装 Git：https://git-scm.com/download/win" -ForegroundColor Yellow
    pause
    exit 1
}

# 项目目录
$projectPath = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $projectPath

Write-Host "📁 项目目录：$projectPath" -ForegroundColor Gray

# 检查 Git 仓库
if (!(Test-Path .git)) {
    Write-Host ""
    Write-Host "🔧 初始化 Git 仓库..." -ForegroundColor Yellow
    git init
    
    # 创建 .gitignore
    if (!(Test-Path .gitignore)) {
        Write-Host "📝 创建 .gitignore 文件..." -ForegroundColor Yellow
        @"
# 备份文件
*.tar.gz
*.zip

# IDE 配置
.vscode/
.idea/

# 系统文件
.DS_Store
Thumbs.db
"@ | Out-File -FilePath .gitignore -Encoding UTF8
    }
}

# 检查远程仓库
$remote = git remote -v 2>$null
if ([string]::IsNullOrWhiteSpace($remote)) {
    Write-Host ""
    Write-Host "🔗 配置 Gitee 仓库..." -ForegroundColor Yellow
    $giteeUser = Read-Host "请输入您的 Gitee 用户名"
    $repoName = Read-Host "请输入仓库名称（默认：wudagun）"
    if ([string]::IsNullOrWhiteSpace($repoName)) {
        $repoName = "wudagun"
    }
    
    $repoUrl = "https://gitee.com/$giteeUser/$repoName.git"
    git remote add origin $repoUrl
    Write-Host "✅ 已添加远程仓库：$repoUrl" -ForegroundColor Green
}

# 显示当前状态
Write-Host ""
Write-Host "📊 当前 Git 状态：" -ForegroundColor Cyan
git status --short

# 添加文件
Write-Host ""
Write-Host "➕ 添加文件到暂存区..." -ForegroundColor Yellow
git add .

# 检查是否有变更
$status = git status --porcelain
if ([string]::IsNullOrWhiteSpace($status)) {
    Write-Host ""
    Write-Host "ℹ️ 没有文件变更，无需提交" -ForegroundColor Cyan
} else {
    # 提交
    Write-Host ""
    Write-Host "💾 提交变更..." -ForegroundColor Yellow
    $defaultMessage = "更新：$(Get-Date -Format 'yyyy-MM-dd HH:mm')"
    $commitMessage = Read-Host "请输入提交信息（直接回车使用：$defaultMessage）"
    if ([string]::IsNullOrWhiteSpace($commitMessage)) {
        $commitMessage = $defaultMessage
    }
    
    git commit -m "$commitMessage"
    Write-Host "✅ 提交成功" -ForegroundColor Green
}

# 推送
Write-Host ""
Write-Host "🚀 推送到 Gitee..." -ForegroundColor Yellow
try {
    git push origin master
    Write-Host "✅ 推送成功！" -ForegroundColor Green
} catch {
    Write-Host "❌ 推送失败，请检查网络连接和仓库权限" -ForegroundColor Red
    pause
    exit 1
}

# 显示部署信息
Write-Host ""
Write-Host "=====================================" -ForegroundColor Green
Write-Host "       🎉 部署操作已完成！           " -ForegroundColor Green
Write-Host "=====================================" -ForegroundColor Green
Write-Host ""
Write-Host "下一步操作：" -ForegroundColor Cyan
Write-Host "1. 访问 Gitee 仓库页面" -ForegroundColor White
Write-Host "2. 点击"服务" → "Gitee Pages"" -ForegroundColor White
Write-Host "3. 点击"更新"按钮重新部署（如果已开启 Pages）" -ForegroundColor White
Write-Host ""
Write-Host "📌 Gitee Pages 地址格式：" -ForegroundColor Yellow
Write-Host "   https://你的用户名.gitee.io/wudagun" -ForegroundColor Cyan
Write-Host ""

$openBrowser = Read-Host "是否在浏览器中打开 Gitee？(y/n)"
if ($openBrowser -eq "y" -or $openBrowser -eq "Y") {
    $remoteUrl = git remote get-url origin
    Start-Process $remoteUrl
}

Write-Host ""
Write-Host "按任意键退出..." -ForegroundColor Gray
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
