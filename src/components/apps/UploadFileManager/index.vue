<script setup lang="ts">
import { NAlert, NButton, NButtonGroup, NCard, NEllipsis, NImage, NImageGroup, NSpin, NUpload, useDialog, useMessage } from 'naive-ui'
import { onMounted, ref } from 'vue'
import { deletes, getList } from '@/api/system/file'
import { set as savePanelConfig } from '@/api/panel/userConfig'
import { RoundCardModal, SvgIcon } from '@/components/common'
import { copyToClipboard, timeFormat } from '@/utils/cmn'
import { t } from '@/locales'
import { useAuthStore, usePanelState } from '@/store'

interface InfoModalState {
  title: string
  show: boolean
  fileInfo: File.Info | null
}
const imageList = ref<File.Info[]>([])
const ms = useMessage()
const dialog = useDialog()
const panelStore = usePanelState()
const authStore = useAuthStore()
const fileUploadUrl = '/api/file/uploadFile'
const loading = ref(false)
const infoModalState = ref<InfoModalState>({
  show: false,
  title: '',
  fileInfo: null,
})

function beforeUpload(data: { file: { name: string, type?: string } }) {
  const name = (data.file?.name || '').toLowerCase()
  const dot = name.lastIndexOf('.')
  const ext = dot >= 0 ? name.slice(dot) : ''
  if (IMAGE_EXTS.includes(ext)) {
    ms.warning(t('apps.uploadsFileManager.imageUseGallery'))
    return false
  }
  return true
}

function handleUploadFinish({ event }: { event?: ProgressEvent }) {
  const target = (event?.target as { response?: string } | undefined)
  if (!target?.response) {
    ms.error(t('common.uploadFail'))
    return
  }
  try {
    const res = JSON.parse(target.response) as { code?: number; msg?: string }
    if (res.code === 0)
      ms.success(t('common.success'))
    else
      ms.error(res.msg || t('common.uploadFail'))
  }
  catch {
    ms.error(t('common.uploadFail'))
  }
  getFileList()
}

const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.ico', '.avif', '.heic', '.bmp']

function isImageFile(item: File.Info) {
  return IMAGE_EXTS.includes((item.ext || '').toLowerCase())
}

function extLabel(item: File.Info) {
  return (item.ext || '').replace('.', '').toUpperCase() || 'FILE'
}

function formatSize(size?: number) {
  if (!size || size <= 0)
    return ''
  const units = ['B', 'KB', 'MB', 'GB']
  let v = size
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(v >= 100 || i === 0 ? 0 : 1)} ${units[i]}`
}

function downloadFile(item: File.Info) {
  const a = document.createElement('a')
  a.href = item.src
  a.download = item.fileName || ''
  a.target = '_blank'
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}

async function getFileList() {
  loading.value = true
  const { data } = await getList<Common.ListResponse<File.Info[]>>({ type: 0 })
  .finally(() => {
    loading.value = false
  })
  // 文件管理只显示非图片文件，图片统一走「图库」
  imageList.value = data.list.filter(f => !IMAGE_EXTS.includes((f.ext || '').toLowerCase()))
}

async function copyImageUrl(text: string) {
  const res = await copyToClipboard(text)
  if (res) {
    ms.success(t('apps.uploadsFileManager.copySuccess'))
    if (window.location.protocol !== 'https:') {
      ms.warning(t('common.noHttpsWarning'))
    }
  }
  else
    ms.error(t('apps.uploadsFileManager.copyFailed'))
}

function handleDelete(id: number) {
  dialog.warning({
    title: t('common.warning'),
    content: t('apps.uploadsFileManager.deleteWarningText'),
    positiveText: t('common.confirm'),
    negativeText: t('common.cancel'),
    onPositiveClick: () => {
      deletesImges(id)
    },
  })
}

async function deletesImges(id: number) {
  try {
    const { code, msg } = await deletes([id])
    if (code === 0) {
      getFileList()
      ms.success(t('common.success'))
    }
    else {
      ms.error(`${t('common.failed')}:${msg}`)
    }
  }
  catch (error) {
    ms.error(t('common.failed'))
  }
}

function handleInfoClick(fileInfo: File.Info) {
  infoModalState.value.fileInfo = fileInfo
  infoModalState.value.show = true
}

function handleSetWallpaper(imgSrc: string) {
  panelStore.panelConfig.backgroundImageSrc = imgSrc
  savePanelConfig({ panel: panelStore.panelConfig }).catch((error) => {
    ms.error(`${t('common.failed')}:${error.msg}`)
  })
}

onMounted(() => {
  getFileList()
})
</script>

<template>
  <div class="h-full overflow-auto p-2">
    <NCard style="border-radius:10px" size="small">
      <NAlert type="info" :bordered="false">
        {{ $t('apps.uploadsFileManager.alertText') }}
        <div class="mt-1 opacity-70">
          {{ $t('apps.uploadsFileManager.filesOnlyTip') }}
        </div>
      </NAlert>

      <div class="flex items-center gap-2 mt-2">
        <NUpload
          :action="fileUploadUrl"
          name="imgfile"
          :headers="{ token: authStore.token || '' }"
          :data="{ type: 0 }"
          :show-file-list="false"
          multiple
          :before-upload="beforeUpload"
          @finish="handleUploadFinish"
        >
          <NButton type="primary" size="small">
            <template #icon>
              <SvgIcon icon="tabler-file-upload" />
            </template>
            {{ $t('apps.gallery.upload') }}
          </NButton>
        </NUpload>
      </div>

      <div v-if="loading" class="w-20 h-[100px] mt-10">
        <NSpin description="loading" />
      </div>

      <div class="flex justify-center mt-2">
        <div v-if="imageList.length === 0 && !loading" class="flex">
          {{ $t('apps.uploadsFileManager.nothingText') }}
        </div>
        <NImageGroup v-else>
          <div class="img-group">
            <NCard
              v-for=" item, index in imageList" :key="index"
              size="small" style="border-radius: 5px;" :bordered="true" hoverable
            >
              <template #cover>
                <div v-if="isImageFile(item)" class="img-card transparent-grid dark:brightness-75">
                  <NImage lazy style="object-fit: contain;height: 100%;" :src="item.src" />
                </div>
                <div v-else class="img-card file-card">
                  <span class="ext-badge">{{ extLabel(item) }}</span>
                </div>
              </template>
              <template #footer>
                <span class="text-xs">
                  <NEllipsis>
                    {{ item.fileName }}
                  </NEllipsis>
                </span>
                <div v-if="formatSize(item.size)" class="text-[11px] opacity-60 mt-[2px]">
                  {{ formatSize(item.size) }}
                </div>
                <div class="flex justify-center mt-[10px]">
                  <NButtonGroup>
                    <NButton size="tiny" tertiary style="cursor: pointer;" :title="$t('apps.uploadsFileManager.copyLink')" @click="copyImageUrl(item.src)">
                      <template #icon>
                        <SvgIcon icon="ion-copy" />
                      </template>
                    </NButton>
                    <NButton size="tiny" tertiary style="cursor: pointer;" :title="timeFormat(item.createTime)" @click="handleInfoClick(item)">
                      <template #icon>
                        <SvgIcon icon="mdi-information-box-outline" />
                      </template>
                    </NButton>
                    <NButton v-if="isImageFile(item)" size="tiny" tertiary style="cursor: pointer;" :title="$t('apps.uploadsFileManager.setWallpaper')" @click="handleSetWallpaper(item.src)">
                      <template #icon>
                        <SvgIcon icon="lucide:wallpaper" />
                      </template>
                    </NButton>
                    <NButton size="tiny" tertiary style="cursor: pointer;" :title="$t('common.download')" @click="downloadFile(item)">
                      <template #icon>
                        <SvgIcon icon="fa6-solid-file-export" />
                      </template>
                    </NButton>
                    <NButton size="tiny" tertiary type="error" style="cursor: pointer;" :title="$t('common.delete')" @click="handleDelete(item.id as number)">
                      <template #icon>
                        <SvgIcon icon="material-symbols-delete" />
                      </template>
                    </NButton>
                  </NButtonGroup>
                </div>
              </template>
            </NCard>
          </div>
        </NImageGroup>
      </div>
    </NCard>

    <RoundCardModal v-model:show="infoModalState.show" style="max-width: 300px;" size="small" :title="$t('apps.uploadsFileManager.infoTitle')">
      <div>
        <div>
          <div class="mb-2">
            <span class="text-slate-500">
              {{ $t('apps.uploadsFileManager.fileName') }}
            </span>
            <div class="text-xs">
              {{ infoModalState.fileInfo?.fileName }}
            </div>
          </div>
          <div class="mb-2">
            <span class="text-slate-500">
              {{ $t('apps.uploadsFileManager.path') }}
            </span>
            <div class="text-xs">
              {{ infoModalState.fileInfo?.src }}
            </div>
          </div>
          <div class="mb-2">
            <span class="text-slate-500">
              {{ $t('apps.uploadsFileManager.uploadTime') }}
            </span>
            <div class="text-xs">
              {{ timeFormat(infoModalState.fileInfo?.createTime) }}
            </div>
          </div>
        </div>
      </div>
    </RoundCardModal>
  </div>
</template>

<style scoped>
.img-card {
  display: flex;
  justify-content: center;
  align-items: center;
  height: 80px;
}

.file-card {
  background: rgba(127, 127, 127, 0.12);
  border-radius: 6px;
}

.ext-badge {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 1px;
  padding: 2px 8px;
  border-radius: 4px;
  background: rgba(127, 127, 127, 0.2);
}

.img-group {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 18px;

}
</style>
