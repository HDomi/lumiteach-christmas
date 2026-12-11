// database.rules.json 생성기.
// Realtime Database 규칙에는 함수가 없어서 같은 조건식을 반복해야 한다.
// 조건식은 여기서 한 번만 정의하고 JSON 으로 펼쳐 쓴다.  실행: npm run rules
import { writeFileSync } from 'node:fs'

// 어드민: 이 기기(익명 로그인)가 adminSessions 에 적어 둔 값이 config/adminPassword 와 같을 때.
// 비밀번호는 GitHub 시크릿 → 배포 때 Actions 가 config 에 써 넣는다 (config 는 아무도 못 읽음).
// 비밀번호를 바꾸면 기존 어드민 기기도 바로 권한을 잃는다.
const PW = "root.child('config').child('adminPassword')"
const ADMIN = `(auth != null && ${PW}.isString() && ${PW}.val().length >= 6 && root.child('adminSessions').child(auth.uid).val() === ${PW}.val())`
/** 관리자 '전체 데이터 삭제' 전용: 노드를 통째로 지우는 것만 허용한다 (노드 단위로 덮어쓰기는 안 됨) */
const ADMIN_WIPE = `${ADMIN} && !newData.exists()`
const MY_MID = "root.child('uidMember').child(auth.uid).val()"
// 선물 · 이미지 · 추첨 결과는 사이트에 들어온 누구나(익명 로그인) 본다.
// 쓰기는 초대 링크로 참여한 사람만, 실명 · PIN · 등록자 연결은 어드민만.
const CAN_VIEW = 'auth != null'
const S = (p) => `root.child('settings').child('${p}')`
const NEW_ROOT = 'newData.parent().parent()'

const str = (min, max) => `newData.isString() && newData.val().length >= ${min} && newData.val().length <= ${max}`
const HTTP_URL = 'newData.isString() && newData.val().length <= 2000 && newData.val().matches(/^https?:\\/\\/[^ ]+$/)'

const ORNAMENT = {
  '.validate': "newData.hasChildren(['shape', 'color'])",
  shape: { '.validate': 'newData.isString() && newData.val().matches(/^(ball|bell|star|gift|drop)$/)' },
  color: { '.validate': 'newData.isString() && newData.val().matches(/^(red|gold|green|pink|cream|blue)$/)' },
  $other: { '.validate': false },
}

const giftCreate = [
  "newData.hasChildren(['name', 'price', 'url', 'anonymous', 'ornament', 'createdAt', 'purchased', 'hasImage'])",
  `${S('registrationOpen')}.val() === true`,
  `(!${S('deadline')}.exists() || ${S('deadline')}.val() === 0 || now <= ${S('deadline')}.val())`,
  `(!${S('priceCap')}.exists() || ${S('priceCap')}.val() === 0 || newData.child('price').val() <= ${S('priceCap')}.val())`,
  "newData.child('createdAt').val() === now",
  "newData.child('purchased').val() === false",
  "!newData.child('purchasedPrice').exists()",
  `root.child('members').child(${MY_MID} + '').exists()`,
  `${NEW_ROOT}.child('giftOwners').child($gid).child('memberId').val() === ${MY_MID}`,
  `((newData.child('anonymous').val() === true && !newData.child('displayName').exists()) || ` +
    `(newData.child('anonymous').val() === false && newData.child('displayName').val() === root.child('members').child(${MY_MID} + '').child('nickname').val()))`,
].join(' && ')

const NICK_KEY = "newData.child('nickname').val().toLowerCase().replace(' ', '')"
// 초대 링크 확인: 참여자에는 초대 코드를 남기지 않는다(링크가 하나뿐이라).
// 같은 쓰기의 viewers/{uid} 에 적힌 코드가 지금 살아 있는 초대 링크인지로 확인한다
const JOIN_VIEWER = `${NEW_ROOT}.child('viewers').child(auth.uid)`
const JOIN_INVITE = `root.child('invites').child(${JOIN_VIEWER}.child('code').val() + '')`
const memberCreate = [
  "newData.hasChildren(['nickname', 'joinedAt', 'createdBy'])",
  "newData.child('createdBy').val() === auth.uid",
  "newData.child('joinedAt').val() === now",
  `${JOIN_VIEWER}.child('via').val() === 'invite'`,
  `${JOIN_INVITE}.child('active').val() === true`,
  `(${JOIN_INVITE}.child('expiresAt').val() === 0 || now < ${JOIN_INVITE}.child('expiresAt').val())`,
  `${NEW_ROOT}.child('nicknames').child(${NICK_KEY}).val() === $mid`,
  `${NEW_ROOT}.child('memberPrivate').child($mid).exists()`,
  `${NEW_ROOT}.child('uidMember').child(auth.uid).val() === $mid`,
].join(' && ')

const CLAIM = `${NEW_ROOT}.child('claims').child(auth.uid)`
const uidMemberValidate = [
  'newData.isString()',
  `(${ADMIN} || ` +
    // 참여 등록: 같은 쓰기에서 내가 만든 새 참여자
    `(!root.child('members').child(newData.val()).exists() && ${NEW_ROOT}.child('members').child(newData.val()).child('createdBy').val() === auth.uid) || ` +
    // 다른 기기에서 다시 참여: 닉네임 + PIN 이 맞을 때
    `(root.child('members').child(newData.val()).exists() && ${CLAIM}.child('memberId').val() === newData.val() && ` +
    `${CLAIM}.child('pin').val() === root.child('memberPrivate').child(newData.val()).child('pin').val()))`,
].join(' && ')

const rules = {
  rules: {
    '.read': false,
    '.write': false,

    settings: {
      '.read': true,
      '.write': ADMIN,
      registrationOpen: { '.validate': 'newData.isBoolean()' },
      deadline: { '.validate': 'newData.isNumber()' },
      eventDate: { '.validate': 'newData.isNumber()' },
      priceCap: { '.validate': 'newData.isNumber() && newData.val() >= 0' },
      maxPerMember: { '.validate': 'newData.isNumber() && newData.val() >= 0 && newData.val() <= 99' },
      // 1인당 개수 제한용: 허용 슬롯 키 목록 (어드민 저장 시 자동 생성)
      allowedSlots: { $slot: { '.validate': 'newData.val() === true' } },
    },

    // 읽기 · 쓰기 모두 막음 (Admin SDK · 콘솔만 접근)
    config: { '.read': false, '.write': false },

    adminSessions: {
      $uid: {
        '.read': 'auth != null && auth.uid === $uid',
        // 비밀번호가 맞을 때만 저장된다 (틀리면 거부). 지우기(로그아웃)는 언제나 가능
        '.write': 'auth != null && auth.uid === $uid',
        '.validate': `newData.isString() && newData.val() === ${PW}.val()`,
      },
    },

    invites: {
      '.read': ADMIN,
      '.write': ADMIN,
      $code: {
        '.read': 'auth != null',
        '.validate': "newData.hasChildren(['active', 'createdAt', 'expiresAt'])",
      },
    },

    displays: {
      '.read': ADMIN,
      '.write': ADMIN,
      $code: {
        '.read': 'auth != null',
        '.validate': "newData.hasChildren(['active', 'createdAt'])",
      },
    },

    viewers: {
      '.read': ADMIN,
      '.write': ADMIN_WIPE,
      $uid: {
        '.read': 'auth != null && auth.uid === $uid',
        '.write': `${ADMIN} || (auth != null && auth.uid === $uid && !data.exists())`,
        '.validate':
          `${ADMIN} || ` +
          `((newData.child('via').val() === 'invite' || newData.child('via').val() === 'claim') && ${NEW_ROOT}.child('uidMember').child($uid).exists()) || ` +
          "(newData.child('via').val() === 'display' && root.child('displays').child(newData.child('code').val() + '').child('active').val() === true)",
      },
    },

    uidMember: {
      '.read': ADMIN,
      '.write': ADMIN_WIPE,
      $uid: {
        '.read': 'auth != null && auth.uid === $uid',
        '.write': `${ADMIN} || (auth != null && auth.uid === $uid && !data.exists())`,
        '.validate': uidMemberValidate,
      },
    },

    claims: {
      '.write': ADMIN_WIPE,
      $uid: {
        '.write': 'auth != null && auth.uid === $uid',
        '.validate': "newData.hasChildren(['memberId', 'pin']) && newData.child('memberId').isString() && newData.child('pin').isString()",
      },
    },

    members: {
      '.read': ADMIN,
      '.write': ADMIN_WIPE,
      $mid: {
        '.read': `auth != null && ${MY_MID} === $mid`,
        '.write': `${ADMIN} || (auth != null && !data.exists() && newData.exists())`,
        '.validate': `${ADMIN} || (${memberCreate})`,
        nickname: { '.validate': `${str(2, 12)} && !newData.val().matches(/[.$#\\[\\]\\/]/)` },
        joinedAt: { '.validate': 'newData.isNumber()' },
        createdBy: { '.validate': 'newData.isString()' },
        // 트리에 걸리는 내 오너먼트 (참여할 때 고른다. 선물과 사람이 1:1 이라 오너먼트는 사람 것)
        ornament: ORNAMENT,
        $other: { '.validate': false },
      },
    },

    memberPrivate: {
      '.read': ADMIN,
      '.write': ADMIN_WIPE,
      $mid: {
        '.write':
          `${ADMIN} || (auth != null && !data.exists() && !root.child('members').child($mid).exists() && ` +
          `${NEW_ROOT}.child('members').child($mid).child('createdBy').val() === auth.uid)`,
        '.validate': "newData.hasChildren(['realName', 'pin'])",
        realName: { '.validate': str(1, 20) },
        pin: { '.validate': 'newData.isString() && newData.val().matches(/^[0-9][0-9][0-9][0-9]$/)' },
        $other: { '.validate': false },
      },
    },

    nicknames: {
      '.read': ADMIN,
      '.write': ADMIN_WIPE,
      $key: {
        '.read': 'auth != null',
        '.write': `${ADMIN} || (auth != null && !data.exists())`,
        '.validate': `newData.isString() && ${NEW_ROOT}.child('members').child(newData.val()).child('nickname').val().toLowerCase().replace(' ', '') === $key`,
      },
    },

    gifts: {
      '.read': CAN_VIEW,
      '.write': ADMIN_WIPE,
      $gid: {
        '.write': `${ADMIN} || (auth != null && !data.exists() && newData.exists())`,
        '.validate': `${ADMIN} || (${giftCreate})`,
        name: { '.validate': str(1, 60) },
        price: { '.validate': 'newData.isNumber() && newData.val() > 0 && newData.val() < 100000000' },
        url: { '.validate': HTTP_URL },
        imageUrl: { '.validate': HTTP_URL },
        hasImage: { '.validate': 'newData.isBoolean()' },
        message: { '.validate': str(0, 300) },
        anonymous: { '.validate': 'newData.isBoolean()' },
        displayName: { '.validate': str(1, 12) },
        ornament: ORNAMENT,
        createdAt: { '.validate': 'newData.isNumber()' },
        purchased: { '.validate': 'newData.isBoolean()' },
        purchasedPrice: { '.validate': 'newData.isNumber() && newData.val() >= 0' },
        $other: { '.validate': false },
      },
    },

    giftOwners: {
      '.read': ADMIN,
      '.write': ADMIN_WIPE,
      $gid: {
        '.read': `auth != null && data.child('memberId').val() === ${MY_MID}`,
        '.write': `${ADMIN} || (auth != null && !data.exists() && newData.exists())`,
        '.validate':
          "newData.hasChildren(['memberId', 'slot']) && newData.child('slot').isString() && " +
          `(${ADMIN} || (newData.child('memberId').val() === ${MY_MID} && ${NEW_ROOT}.child('gifts').child($gid).exists() && ` +
          `${NEW_ROOT}.child('memberGifts').child(newData.child('memberId').val()).child(newData.child('slot').val()).val() === $gid))`,
      },
    },

    memberGifts: {
      '.write': ADMIN_WIPE,
      $mid: {
        '.read': `${ADMIN} || (auth != null && ${MY_MID} === $mid)`,
        $slot: {
          '.write': `${ADMIN} || (auth != null && ${MY_MID} === $mid && !data.exists() && newData.exists())`,
          '.validate':
            `newData.isString() && (${ADMIN} || (${S('allowedSlots')}.child($slot).val() === true && ` +
            "newData.parent().parent().parent().child('giftOwners').child(newData.val()).child('memberId').val() === $mid))",
        },
      },
    },

    giftImages: {
      '.read': CAN_VIEW,
      '.write': ADMIN_WIPE,
      $gid: {
        '.write':
          `${ADMIN} || (auth != null && !data.exists() && newData.exists() && ` +
          `${NEW_ROOT}.child('giftOwners').child($gid).child('memberId').val() === ${MY_MID})`,
        '.validate': "newData.isString() && newData.val().beginsWith('data:image/') && newData.val().length < 400000",
      },
    },

    budget: { '.read': ADMIN, '.write': ADMIN },
    draw: {
      '.read': CAN_VIEW,
      '.write': ADMIN,
      // TV 추첨 무대 (어드민이 '추첨 시작'을 누르면 lineup)
      stage: {
        '.validate': "newData.hasChildren(['phase', 'at'])",
        phase: { '.validate': "newData.isString() && newData.val().matches(/^(lineup)$/)" },
        at: { '.validate': 'newData.isNumber()' },
        // 레이스가 끝나면 TV(익명 로그인)가 한 번만 적는다 → 어드민 '추첨 완료' 표시용.
        // 무대가 열려 있고, 아직 안 적혔고, 서버 시각일 때만
        doneAt: {
          '.write': "auth != null && data.parent().child('at').exists() && !data.exists() && newData.exists()",
          '.validate': 'newData.isNumber() && newData.val() === now',
        },
        $other: { '.validate': false },
      },
      $other: { '.validate': false },
    },
  },
}

writeFileSync(new URL('../database.rules.json', import.meta.url), JSON.stringify(rules, null, 2) + '\n')
console.log('database.rules.json written')
