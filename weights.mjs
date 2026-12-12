import fs from 'node:fs'
import crypto from 'node:crypto'
import models from './src/models.json' with {type:'json'}
for(const {id,sha} of models){
 const r=await fetch('https://storage.googleapis.com/mediapipe-models/object_detector/'+id+'/float32/1/'+id+'.tflite')
 if(!r.ok)throw Error(id+' HTTP '+r.status)
 const b=Buffer.from(await r.arrayBuffer())
 if(crypto.createHash('sha256').update(b).digest('hex')!==sha)throw Error(id+' checksum mismatch')
 fs.writeFileSync((process.env.MODELS||'/tmp')+'/'+id+'.tflite',b)
}
