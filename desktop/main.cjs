const {app,BrowserWindow,protocol,net}=require('electron');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
protocol.registerSchemesAsPrivileged([{scheme:'nocturnals',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
app.whenReady().then(()=>{
 const root=path.resolve(__dirname);
 protocol.handle('nocturnals',req=>{
  const url=new URL(req.url); const relative=decodeURIComponent(url.pathname).replace(/^\/+/, '')||'index.html';
  const file=path.resolve(root,relative);
  if(url.hostname!=='game'||!file.startsWith(root+path.sep))return new Response('Forbidden',{status:403});
  return net.fetch(pathToFileURL(file).href);
 });
 const launch=()=>{const win=new BrowserWindow({width:1440,height:950,minWidth:380,minHeight:600,backgroundColor:'#09090e',webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true}});win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',(e,u)=>{if(!u.startsWith('nocturnals://game/'))e.preventDefault();});win.loadURL('nocturnals://game/');};
 launch();app.on('activate',()=>{if(!BrowserWindow.getAllWindows().length)launch();});
});
app.on('window-all-closed',()=>app.quit());
