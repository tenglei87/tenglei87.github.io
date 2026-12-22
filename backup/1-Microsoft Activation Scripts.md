### 1、MAS是什么？

开源的 Windows 和 Office 激活工具，支持 HWID、Ohook、TSforge 和在线 KMS 激活方法，并提供高级故障排除功能。

### 2、如何使用？

打开Powershell，复制以下命令回车即可：

`irm https://get.activated.win | iex`

如果因网络原因可以尝试以下命令：

`iex (curl.exe -s --doh-url https://1.1.1.1/dns-query https://get.activated.win | Out-String)`

### 3、更多说明

https://github.com/massgravel/Microsoft-Activation-Scripts