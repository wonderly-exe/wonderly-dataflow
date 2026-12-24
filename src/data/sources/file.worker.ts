import { importFile, type FileInput } from './file'

self.onmessage = ({ data }: MessageEvent<FileInput>) => {
  try {
    self.postMessage({ ok: true, dataset: importFile(data) })
  } catch (error) {
    self.postMessage({ ok: false, message: error instanceof Error ? error.message : 'The file could not be read.' })
  }
}
