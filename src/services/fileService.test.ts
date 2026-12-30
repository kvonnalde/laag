import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Capacitor } from '@capacitor/core'
import { Filesystem, Directory } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { saveFile, shareFile } from './fileService'

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn(), getPlatform: vi.fn() } }))
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Documents: 'DOCUMENTS', Cache: 'CACHE' },
  Filesystem: { checkPermissions: vi.fn(), requestPermissions: vi.fn(), writeFile: vi.fn() },
}))
vi.mock('@capacitor/share', () => ({ Share: { share: vi.fn() } }))

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true)
  vi.mocked(Capacitor.getPlatform).mockReturnValue('android')
  vi.mocked(Filesystem.writeFile).mockResolvedValue({ uri: 'file://local/statement.pdf' })
})
describe('native file operations', () => {
  it('saves generated files only after storage permission is granted', async () => {
    vi.mocked(Filesystem.checkPermissions).mockResolvedValue({ publicStorage: 'prompt' })
    vi.mocked(Filesystem.requestPermissions).mockResolvedValue({ publicStorage: 'granted' })
    const result = await saveFile(new Blob(['local report'], { type: 'application/pdf' }), 'statement.pdf')
    expect(Filesystem.writeFile).toHaveBeenCalledWith({ path: 'statement.pdf', directory: Directory.Documents, data: btoa('local report') })
    expect(result).toContain('Saved to app documents')
  })
  it('surfaces permission denial without claiming the file was saved', async () => {
    vi.mocked(Filesystem.checkPermissions).mockResolvedValue({ publicStorage: 'denied' })
    vi.mocked(Filesystem.requestPermissions).mockResolvedValue({ publicStorage: 'denied' })
    await expect(saveFile(new Blob(['report']), 'statement.pdf')).rejects.toThrow('permission was denied')
    expect(Filesystem.writeFile).not.toHaveBeenCalled()
  })
  it('shares a local cached file without requiring document storage access', async () => {
    await shareFile(new Blob(['report'], { type: 'application/pdf' }), 'statement.pdf')
    expect(Filesystem.writeFile).toHaveBeenCalledWith(expect.objectContaining({ directory: Directory.Cache }))
    expect(Filesystem.checkPermissions).not.toHaveBeenCalled()
    expect(Share.share).toHaveBeenCalledWith(expect.objectContaining({ files: ['file://local/statement.pdf'] }))
  })
})
