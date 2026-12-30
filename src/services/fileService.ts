import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

export function safeFileName(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 80) || 'laag'
}

async function base64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the generated file.'))
    reader.onload = () => {
      if (typeof reader.result !== 'string') reject(new Error('Invalid file encoding.'))
      else resolve(reader.result.split(',')[1])
    }
    reader.readAsDataURL(blob)
  })
}

export async function saveFile(blob: Blob, filename: string): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    if (Capacitor.getPlatform() === 'android') {
      const permissions = await Filesystem.checkPermissions()
      if (permissions.publicStorage !== 'granted') {
        const requested = await Filesystem.requestPermissions()
        if (requested.publicStorage !== 'granted') throw new Error('File storage permission was denied. Allow storage access or use Share instead.')
      }
    }
    const saved = await Filesystem.writeFile({ path: filename, directory: Directory.Documents, data: await base64(blob) })
    return `Saved to app documents: ${saved.uri}`
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url; link.download = filename
  document.body.append(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
  return 'Download started. Keep this file somewhere safe.'
}

export async function shareFile(blob: Blob, filename: string): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    const file = await Filesystem.writeFile({ path: filename, directory: Directory.Cache, data: await base64(blob) })
    await Share.share({ title: 'LAAG financial statement', files: [file.uri], dialogTitle: 'Share statement' })
    return 'Share sheet opened.'
  }
  const file = new File([blob], filename, { type: blob.type })
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'LAAG financial statement' })
    return 'Statement shared.'
  }
  return saveFile(blob, filename)
}
