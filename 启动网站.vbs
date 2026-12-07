' Hextech ARAM Helper - launcher
' Starts the local Vite dev server and opens the page.
' Screenshot OCR and the in-page update button both need this local server.
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)

Function IsHelperServer(port)
    On Error Resume Next
    Set http = CreateObject("MSXML2.XMLHTTP")
    http.Open "GET", "http://127.0.0.1:" & port & "/api/update-data/status", False
    http.Send
    IsHelperServer = (http.Status = 200)
    On Error GoTo 0
End Function

Function FindHelperPort()
    Dim p
    FindHelperPort = 0
    ' Vite increments the port when 8650 is taken; scan a small range.
    For p = 8650 To 8660
        If IsHelperServer(p) Then
            FindHelperPort = p
            Exit For
        End If
    Next
End Function

port = FindHelperPort()

If port = 0 Then
    If Not fso.FolderExists(dir & "\node_modules") Then
        sh.Run "cmd /c title Installing dependencies & cd /d """ & dir & """ & npm install", 0, True
    End If
    sh.Run "cmd /c title Hextech ARAM Helper & cd /d """ & dir & """ & npm run dev", 0, False

    For i = 1 To 60
        WScript.Sleep 500
        port = FindHelperPort()
        If port <> 0 Then Exit For
    Next
End If

If port = 0 Then
    MsgBox "本地服务启动失败。请确认已安装 Node.js，并在项目目录执行 npm install。", 16, "海克斯大乱斗助手"
    WScript.Quit 1
End If

sh.Run "http://127.0.0.1:" & port & "/", 1, False
