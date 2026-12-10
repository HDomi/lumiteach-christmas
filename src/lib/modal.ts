// 모달이 겹쳐 열려도 Esc 는 맨 위 모달 하나만 닫게 한다
import { onBeforeUnmount, onMounted } from 'vue'

const stack: symbol[] = []

export function useModalEsc(close: () => void) {
  const id = Symbol('modal')
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && stack[stack.length - 1] === id) close()
  }
  onMounted(() => {
    stack.push(id)
    document.addEventListener('keydown', onKey)
  })
  onBeforeUnmount(() => {
    stack.splice(stack.indexOf(id), 1)
    document.removeEventListener('keydown', onKey)
  })
}
