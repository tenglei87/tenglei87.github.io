# K40S 刷 LineageOS 系统



> **背景**：闲置的 Redmi K40S 默认升级到澎湃 OS 1 后有些卡顿，记录一下绕过官方限制解锁 Bootloader 并刷入 LineageOS 的流程。

---

## 一、解锁 Bootloader（绕开官方限制）

### 1. 下载并解压 PHP 环境

前往 PHP 官网下载 Windows 版 PHP 8.3 并解压到根目录（如 `C:\php-8.3.35-nts-Win32-vs16-x64`）：

- **下载地址**：<https://www.php.net/downloads.php?os=windows&osvariant=windows-downloads&version=8.3>
- **建议版本**：`VS16 x64 Non Thread Safe` → `Zip` 压缩包

![下载 PHP 8.3 VS16 x64 Non Thread Safe Zip](https://files.seeusercontent.com/2026/10/19/pqL9/1.jpg)

### 2. 下载 Xiaomi-HyperOS-BootLoader-Bypass

- **下载地址**：<https://github.com/MlgmXyysd/Xiaomi-HyperOS-BootLoader-Bypass/releases/tag/1.0-fix>
- **需下载的资源文件**：
  - `Bypass-1.0-fix-universal.zip`
  - `Settings_Redmi_marble_V816.0.5.0.UMRINXM.zip`

![下载 Xiaomi-HyperOS-BootLoader-Bypass 相关文件](https://files.seeusercontent.com/2026/10/19/eAu7/2.jpg)

> **注意**：先安装 `Settings_Redmi_marble_V816.0.5.0.UMRINXM.zip` 里面的 APK 程序，覆盖替换系统自带的「设置」（可解决绑定时的 `10000` 错误，绑定完成后可卸载更新）。

### 3. 合并文件到 PHP 目录

将第 2 步中 `Bypass-1.0-fix-universal.zip` 解压出的所有文件（`adb.php`、`bypass.cmd`、`bypass.php`、`bypass`）复制到第 1 步解压的 PHP 根目录下。

![将绕过脚本复制到 PHP 解压根目录](https://files.seeusercontent.com/2026/10/19/3Vdf/3.jpg)

### 4. 修改 `php.ini` 配置

1. 编辑 PHP 目录下的 `php.ini` 文件；
2. 查找以下配置项：
   ```ini
   ;extension_dir = "ext"
   ```
3. 去掉前面的分号 `;`，改为：
   ```ini
   extension_dir = "ext"
   ```
4. 保存文件。

![编辑 php.ini 取消 extension_dir 注释](https://files.seeusercontent.com/2026/10/19/f5Pw/4.jpg)

### 5. 开启手机开发者选项

在手机上打开 **开发者选项**，依次开启以下三项开关：

- **OEM 解锁**（允许解锁引导加载程序）
- **USB 调试**
- **USB 调试（安全设置）**

![开发者选项中开启 OEM 解锁、USB 调试与 USB 调试（安全设置）](https://files.seeusercontent.com/2026/10/19/1neN/5.jpg)

### 6. 绑定账号和设备

1. **下载小米官方解锁工具**并解压：
   - 下载地址：<https://www.miui.com/unlock/download.html>
2. **进入 Bootloader 模式**：手机关机后，同时按住 **开机键 + 音量下键**。
3. **手动安装驱动**：连接手机到电脑，打开「设备管理器」，手动选择解锁工具目录下的驱动文件夹安装（例如 `miflash_unlock_x.x\driver\win10`）。

   ![小米解锁工具中的驱动目录 driver/win10](https://files.seeusercontent.com/2026/10/19/pZb4/6.jpg)

4. **运行绕过脚本**：手机开机连接电脑后，双击打开 PHP 目录下的 `bypass.cmd`，手机会自动跳转到「开发者选项」（若未自动跳转则手动打开），命令行界面会提示：
   ```text
   Now you can bind account in the developer options.
   ```
5. **绑定账号**：在开发者选项中选择 **设备解锁状态**，点击 **绑定账号和设备**。

### 7. 正式解锁（等待 168 小时）

使用小米官方解锁工具执行解锁，首次绑定后通常需要等待 **168 小时**（7 天）：

> **提示**：「您的账号与设备的绑定时间太短，请 168 小时后再试，期间请勿在手机上重复绑定，否则会重新计时。」

![小米解锁工具提示需等待 168 小时后再试](https://files.seeusercontent.com/2026/10/19/hD3a/7.jpg)

- **更详细的步骤及错误说明参考**：<https://www.bilibili.com/opus/908631014747668585>

---

## 二、LineageOS 系统下载及安装步骤

K40S（代号 `munch`）官方 Wiki 刷机与下载指南：

- **LineageOS Wiki**：<https://wiki.lineageos.org/devices/munch/variant2>