import react from '@vitejs/plugin-react-swc'
import path from 'node:path'
const root=process.cwd()
export default {root,base:'./',publicDir:false,plugins:[react()],resolve:{alias:[{find:'@',replacement:'/src'}]},css:{postcss:root},build:{outDir:process.env.OUT,emptyOutDir:true,minify:false,rollupOptions:{input:'.perf-tmp/index.html'}}}
