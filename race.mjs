import {parentPort as port,workerData} from 'node:worker_threads'
import {runRace} from './race-loop.mjs'
const race=runRace(workerData,m=>port.postMessage(m))
port.on('message',race.receive)
