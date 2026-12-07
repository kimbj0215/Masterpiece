Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
strScriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
strStartup = WshShell.SpecialFolders("Startup")

Set oShortcut = WshShell.CreateShortcut(strStartup & "\MyStoryWidget.lnk")
oShortcut.TargetPath = strScriptDir & "\run_widget.vbs"
oShortcut.WorkingDirectory = strScriptDir
oShortcut.Save
