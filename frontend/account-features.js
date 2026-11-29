import { api } from './api.js';
import { label, cardCompany } from './labels.js';
import {
  h,
  id,
  heading,
  picture,
  pageHead,
  panel,
  field,
  empty,
  money,
  date,
} from './service-ui.js';

export function createAccount(ui, payments) {
  const reload = (page, params = {}) => ui.go(page, params);
  const save = async (path, method, body, page) => {
    await api(path, { method, body });
    ui.notify('저장했습니다.');
    if (page) reload(page);
  };
  const accountFields = () =>
    field('bankName', '은행명') +
    field('accountHolder', '예금주') +
    field('accountNumber', '모의 계좌번호', 'text', '', {
      help: '시제품 정산에는 가상 계좌 정보를 입력하세요.',
    });
  function creatorForm(existing = false) {
    return ui.form(
      accountFields() +
        (!existing
          ? field('agree', '창작자 약관에 동의합니다.', 'checkbox')
          : ''),
      async (data) =>
        save(
          '/creators/me',
          existing ? 'PATCH' : 'POST',
          {
            payoutAccount: {
              bankName: data.bankName,
              accountHolder: data.accountHolder,
              accountNumber: data.accountNumber,
            },
            ...(!existing ? { agreedTermIds: ['term-creator'] } : {}),
          },
          'creator',
        ),
      existing ? '정산 계좌 변경' : '창작자 등록',
    );
  }
  async function security() {
    const identities = await api('/users/me/identities');
    return (
      heading('계정·보안') +
      panel(
        '<h2>비밀번호 변경</h2>' +
          ui.form(
            field('currentPassword', '현재 비밀번호', 'password') +
              field('newPassword', '새 비밀번호', 'password', '', {
                help: '8자 이상, 영문·숫자·특수문자를 포함해 주세요.',
              }),
            (data) => save('/users/me/password', 'PUT', data),
            '비밀번호 변경',
          ) +
          '<h2>로그인 수단</h2>' +
          identities.items
            .map(
              (item) =>
                '<div class="list-row"><span>' +
                h(item.provider) +
                ' · ' +
                h(item.identifier) +
                '</span>' +
                ui.action('연동 해제', () =>
                  ui.confirm(
                    '연동 해제',
                    '마지막 로그인 수단은 해제할 수 없습니다.',
                    () =>
                      save(
                        '/users/me/identities/' + id(item.provider),
                        'DELETE',
                        undefined,
                        'security',
                      ),
                  ),
                ) +
                '</div>',
            )
            .join('') +
          ui.action('Discord 연동', () => {
            location.href = '/api/v1/auth/discord?mode=LINK&redirectPath=/';
          }) +
          ui.link('약관·회원 탈퇴', 'agreements'),
      )
    );
  }
  async function settings() {
    const data = await api('/users/me/settings');
    const labels = {
      comment: '댓글·답글',
      like: '좋아요',
      follow: '팔로우',
      sale: '판매·후원',
      generation: '생성 완료·실패',
      marketing: '마케팅 수신',
    };
    return (
      heading('알림 설정') +
      panel(
        ui.form(
          Object.entries(labels)
            .map(([key, label]) =>
              field(key, label, 'checkbox', data.notifications[key], {
                optional: true,
              }),
            )
            .join(''),
          (data) =>
            save('/users/me/settings', 'PATCH', { notifications: data }),
          '설정 저장',
        ),
      )
    );
  }
  async function agreements() {
    const user = await api('/users/me');
    const terms = (await api('/terms')).items.filter(
      (t) => user.isCreator || t.type !== 'CREATOR',
    );
    return (
      heading('약관·회원 탈퇴') +
      panel(
        ui.form(
          terms
            .map(
              (t) =>
                field(
                  t.id,
                  t.title + (t.required ? ' (필수)' : ' (선택)'),
                  'checkbox',
                  t.required,
                  { optional: !t.required },
                ) +
                ui.action('약관 내용', async () => {
                  const detail = await api('/terms/' + id(t.id));
                  ui.dialog(
                    detail.title,
                    '<div class="terms">' + h(detail.content) + '</div>',
                  );
                }),
            )
            .join(''),
          (data) =>
            save('/users/me/agreements', 'PUT', {
              agreedTermIds: terms.filter((t) => data[t.id]).map((t) => t.id),
            }),
          '선택한 동의 상태 저장',
          '<p class="muted">필수 항목은 동의해야 합니다. 선택 항목을 포함해 현재 선택한 전체 상태로 저장합니다.</p>',
        ) +
          '<h2>회원 탈퇴</h2>' +
          ui.form(
            field('confirmText', '확인을 위해 탈퇴를 입력하세요.'),
            async (data) => {
              if (data.confirmText !== '탈퇴')
                throw Error('탈퇴를 정확히 입력해 주세요.');
              await api('/users/me', { method: 'DELETE', body: data });
              location.assign('/');
            },
            '탈퇴 신청',
          ),
      )
    );
  }
  async function discordSignup() {
    const terms = (await api('/terms')).items.filter(
      (t) => t.type !== 'CREATOR',
    );
    return (
      heading('Discord 가입 완료') +
      panel(
        ui.form(
          field('nickname', '닉네임') +
            terms
              .map((t) =>
                field(t.id, t.title, 'checkbox', false, {
                  optional: !t.required,
                }),
              )
              .join(''),
          async (data) => {
            await api('/auth/discord/signup', {
              method: 'POST',
              body: {
                nickname: data.nickname,
                agreedTermIds: terms.filter((t) => data[t.id]).map((t) => t.id),
              },
            });
            history.replaceState(null, '', '/');
            location.assign('/');
          },
          '가입 완료',
        ),
      )
    );
  }
  async function notifications(params) {
    const count = await api('/notifications/unread-count');
    const list = await ui.paginate(
      '/notifications' + (params.unread ? '?unreadOnly=true' : ''),
      (items) =>
        panel(
          items
            .map(
              (n) =>
                '<article class="list-row"><div><strong>' +
                h(n.title) +
                '</strong><p>' +
                h(n.body) +
                '</p><small>' +
                date(n.createdAt) +
                (n.isRead ? ' · 읽음' : ' · 안 읽음') +
                '</small></div><div class="row">' +
                ui.action('열기', () => {
                  const routes = {
                    POST: 'post',
                    USER: 'user',
                    PRODUCT: 'product',
                    SET: 'set',
                    GENERATION: 'job',
                    JOB: 'job',
                    EMOTICON: 'editor',
                    REPORT: 'reports',
                    SETTLEMENT: 'creator',
                  };
                  if (routes[n.targetType] && n.targetId)
                    ui.go(routes[n.targetType], { id: n.targetId });
                  else
                    ui.dialog(n.title, '<p>' + h(n.body || n.title) + '</p>');
                }) +
                (!n.isRead
                  ? ui.action('읽음', () =>
                      save(
                        '/notifications/' + id(n.id) + '/read',
                        'PATCH',
                        undefined,
                        'notifications',
                      ),
                    )
                  : '') +
                ui.action('삭제', () =>
                  save(
                    '/notifications/' + id(n.id),
                    'DELETE',
                    undefined,
                    'notifications',
                  ),
                ) +
                '</div></article>',
            )
            .join(''),
        ),
      { ...params, route: 'notifications' },
      { empty: empty(params.unread ? '안 읽은 알림이 없어요.' : '새 알림이 없어요. 좋아요, 댓글, 결제 소식이 여기에 모여요.') },
    );
    return (
      heading('알림', '안 읽은 알림 ' + count.count + '개') +
      '<div class="row space">' +
      ui.action('전체 읽음', () =>
        save('/notifications/read-all', 'POST', undefined, 'notifications'),
      ) +
      ui.link(params.unread ? '모두 보기' : '안 읽은 알림만', 'notifications', {
        unread: !params.unread,
      }) +
      '</div>' +
      list
    );
  }
  async function wallet(params) {
    const data = await api('/wallet');
    const tab = params.tab || 'credit';
    const menus =
      '<div class="row space">' +
      ui.link('크레딧 내역', 'wallet', { tab: 'credit' }) +
      ui.link('포인트 내역', 'wallet', { tab: 'point' }) +
      ui.link('보상 규칙', 'wallet', { tab: 'rewards' }) +
      '</div>';
    const history =
      tab === 'rewards'
        ? panel(
            (await api('/rewards/rules')).rules
              .map(
                (r) =>
                  '<div class="list-row"><span>' +
                  h(r.label || r.key || r.rule) +
                  '</span><span>' +
                  h(r.points || r.amount || 0) +
                  ' 포인트</span></div>',
              )
              .join(''),
          )
        : await ui.paginate(
            '/wallet/' +
              (tab === 'point' ? 'point' : 'credit') +
              '-transactions',
            (items) =>
              panel(
                items
                  .map(
                    (r) =>
                      '<div class="list-row"><div>' +
                      h(r.reason || label(r.type)) +
                      '<small> · ' +
                      date(r.createdAt) +
                      '</small></div><strong>' +
                      h(r.amount) +
                      '</strong></div>',
                  )
                  .join(''),
              ),
            { ...params, route: 'wallet' },
          );
    const packages = (await api('/credit-packages')).items;
    return (
      heading('지갑·충전') +
      panel(
        '<p class="balance">' +
          h(data.credit.balance) +
          ' 크레딧</p><p>예약 ' +
          h(data.credit.reserved) +
          ' 크레딧 · 활동 ' +
          h(data.activityPoint.balance) +
          ' 포인트</p>' +
          ui.link('구독 요금제', 'subscription') +
          ui.form(
            field('points', '교환할 포인트', 'number', 100, {
              min: 100,
              step: 100,
              help: '서버 정책의 비율과 월간 한도가 적용됩니다.',
            }),
            async (values, form) => {
              await api('/wallet/point-exchanges', {
                method: 'POST',
                body: values,
                idempotencyKey: ui.key(form),
              });
              ui.go('wallet');
              ui.notify('교환했습니다.');
            },
            '포인트 교환',
          ) +
          '<h2>크레딧 패키지</h2>' +
          packages
            .map((pkg) => {
              let key = crypto.randomUUID();
              return (
                '<div class="list-row"><span>' +
                h(pkg.name) +
                ' · ' +
                h(pkg.credits) +
                ' 크레딧 · ' +
                money(pkg.price) +
                '</span>' +
                ui.action('충전', () =>
                  payments.order('CREDIT_PACKAGE', pkg.id, key),
                ) +
                '</div>'
              );
            })
            .join(''),
      ) +
      menus +
      history
    );
  }
  async function subscription(params) {
    const [plans, state] = await Promise.all([
      api('/subscription-plans'),
      api('/subscriptions/me'),
    ]);
    const invoices = await ui.paginate(
      '/subscriptions/me/invoices',
      (items) =>
        panel(
          '<h2>구독 청구서</h2>' +
            items
              .map(
                (i) =>
                  '<div class="list-row"><div>' +
                  h(label(i.planCode)) +
                  ' · ' +
                  h(label(i.status)) +
                  '<p class="muted">' +
                  date(i.periodStart) +
                  ' ~ ' +
                  date(i.periodEnd) +
                  '</p><p>' +
                  h(i.failReason) +
                  '</p></div><span>' +
                  money(i.amount) +
                  '</span></div>',
              )
              .join(''),
        ),
      { ...params, route: 'subscription' },
    );
    const sub = state.subscription;
    return (
      heading('구독 관리', '요금·생성 한도·우선 대기열을 확인하세요.') +
      '<div class="grid">' +
      plans.items
        .map((p) =>
          panel(
            '<h2>' +
              h(p.name) +
              (state.plan.code === p.code ? ' <span class="badge ok">이용 중</span>' : '') +
              '</h2><p class="balance">' +
              money(p.price) +
              '</p><p>' +
              (p.monthlyCredits ? '월 ' + h(p.monthlyCredits) + ' 크레딧' : '구독 크레딧 없음') +
              ' · 일 ' +
              h(p.dailyGenerationLimit) +
              '회</p><p>우선 대기열 ' +
              (p.priorityQueue ? '제공' : '미제공') +
              ' · 판매 수수료 ' +
              Number(p.sellerFeeRate * 100).toFixed(1) +
              '%</p>' +
              (p.code === 'FREE' || state.plan.code === p.code
                ? '<p class="muted">' + (p.code === 'FREE' ? '기본 요금제' : '현재 이용 중인 요금제') + '</p>'
                : sub
                  ? ui.action('다음 결제일부터 변경', () =>
                      ui.confirm(
                        '요금제 변경',
                        p.name + ' 요금제로 변경 예약합니다.',
                        () =>
                          save(
                            '/subscriptions/me',
                            'PATCH',
                            { planCode: p.code },
                            'subscription',
                          ),
                      ),
                    )
                  : ui.action(
                      '카드 등록 후 구독',
                      () => payments.billing(p.code),
                      true,
                    )),
          ),
        )
        .join('') +
      '</div>' +
      panel(
        '<h2>현재 구독</h2><p>' +
          h(state.plan.name) +
          '</p>' +
          (sub
            ? '<p>' +
              h(label(sub.status)) +
              (sub.cancelAtPeriodEnd
                ? ' · ' + date(sub.currentPeriodEnd) + '에 해지됩니다'
                : ' · 다음 결제 ' + date(sub.nextBillingAt)) +
              '</p><p>카드 ' +
              h(cardCompany(sub.card.company)) +
              ' ' +
              h(sub.card.numberMasked) +
              '</p><p>변경 예약 ' +
              h(sub.scheduledPlanCode || '없음') +
              '</p><div class="row">' +
              ui.action('결제 카드 변경', () =>
                payments.billing(sub.planCode, true),
              ) +
              (sub.cancelAtPeriodEnd
                ? ui.action('해지 예약 취소', () =>
                    save(
                      '/subscriptions/me/resume',
                      'POST',
                      undefined,
                      'subscription',
                    ),
                  )
                : ui.action('기간 종료 시 해지', () =>
                    ui.confirm(
                      '구독 해지',
                      '현재 이용 기간이 끝날 때 해지됩니다.',
                      () =>
                        save(
                          '/subscriptions/me',
                          'DELETE',
                          undefined,
                          'subscription',
                        ),
                    ),
                  )) +
              '</div>'
            : '<p>유료 구독을 이용 중이지 않습니다.</p>'),
      ) +
      invoices
    );
  }
  async function creator(params) {
    const me = await api('/users/me');
    if (!me.isCreator) {
      const terms = (await api('/terms')).items.filter(
        (t) => t.type === 'CREATOR',
      );
      return (
        pageHead('창작자 등록', '내가 만든 이모티콘과 프롬프트를 마켓에서 팔 수 있어요.') +
        panel(
          '<h2>이렇게 진행돼요</h2><ol class="steps"><li><b>등록</b> 창작자 약관에 동의하고 정산 계좌를 입력해요.</li><li><b>상품 올리기</b> 내 이모티콘 세트나 프롬프트 템플릿에 가격을 정해 마켓에 올려요.</li><li><b>수익·정산</b> 팔릴 때마다 수익이 쌓이고, 원할 때 정산을 신청해요.</li></ol>',
        ) +
        panel(
          terms
            .map((t) =>
              ui.action(t.title, async () => {
                const d = await api('/terms/' + id(t.id));
                ui.dialog(
                  d.title,
                  '<div class="terms">' + h(d.content) + '</div>',
                );
              }),
            )
            .join('') + creatorForm(),
        )
      );
    }
    const TABS = [
      ['products', '판매 상품', '마켓에 올려 둔 내 상품이에요.'],
      ['sales', '판매 내역', '누가 어떤 상품을 얼마에 샀는지 보여 줘요.'],
      ['ledger', '수익 장부', '판매 수익, 수수료, 정산이 쌓이는 기록이에요.'],
      ['settlements', '정산', '쌓인 수익을 계좌로 받을 수 있게 신청해요.'],
      ['donations', '받은 후원', '팬들이 보내 준 후원이에요.'],
      ['account', '정산 계좌', '수익을 받을 계좌 정보예요.'],
    ];
    const tab = TABS.some(([key]) => key === params.tab) ? params.tab : 'products';
    const [balance, productCount, saleCount] = await Promise.all([
      api('/seller/balance'),
      api('/seller/products?size=1').catch(() => ({ totalElements: 0 })),
      api('/seller/sales?size=1').catch(() => ({ totalElements: 0 })),
    ]);
    const stat = (name, value, note = '') =>
      '<div class="stat"><span>' +
      h(name) +
      '</span><b>' +
      h(value) +
      '</b>' +
      (note ? '<small>' + h(note) + '</small>' : '') +
      '</div>';
    const head =
      pageHead(
        '창작자 센터',
        me.nickname + ' 님의 판매 현황이에요.',
        ui.action('+ 상품 올리기', () => ui.go('product-edit'), true),
      ) +
      '<div class="stat-grid">' +
      stat('정산 가능 금액', money(balance.availableAmount), '지금 신청할 수 있는 수익') +
      stat('정산 대기 중', money(balance.pendingAmount), '신청했고 아직 지급 전') +
      stat('누적 수익', money(balance.totalEarned), '수수료 ' + Math.round(balance.feeRate * 1000) / 10 + '% 반영') +
      stat('판매 현황', productCount.totalElements + '개 · ' + saleCount.totalElements + '건', '올린 상품 · 판매 건수') +
      '</div>' +
      ui.segments(
        TABS.map(([key, name]) => [key, name]),
        tab,
        (key) => ui.go('creator', { tab: key }),
      ) +
      '<p class="muted tab-help">' +
      h(TABS.find(([key]) => key === tab)[2]) +
      '</p>';
    const rows = (items, render) => panel(items.map(render).join(''));
    const emptyWith = (text, action = '') =>
      '<div class="empty"><p>' + h(text) + '</p>' + action + '</div>';
    const page = (path, render, emptyHtml) =>
      ui.paginate(path, (items) => rows(items, render), { ...params, route: 'creator', tab }, { empty: emptyHtml });
    const TYPE = { EMOTICON_SET: '이모티콘 세트', PROMPT_TEMPLATE: '프롬프트 템플릿', RECIPE_BUNDLE: '프롬프트 템플릿' };

    if (tab === 'account') {
      const data = await api('/creators/me');
      return (
        head +
        panel(
          '<p><b>' + h(data.payoutAccount.bankName) + '</b> · ' + h(data.payoutAccount.accountNumberMasked) + '</p>' +
            '<p class="muted">계좌를 바꾸려면 아래에 새 정보를 입력해 주세요.</p>' +
            creatorForm(true),
        )
      );
    }
    if (tab === 'products')
      return (
        head +
        (await page(
          '/seller/products',
          (p) =>
            '<div class="list-row"><div class="row">' +
            '<span class="mini-thumb">' + picture(p.thumbnailUrl, p.title) + '</span>' +
            '<div><strong>' + h(p.title) + '</strong><p class="muted">' +
            h(TYPE[p.type] || p.type) + ' · ' + money(p.price) + ' · 판매 ' + h(p.salesCount) + '건 · 후기 ' + h(p.reviewCount) +
            '</p></div></div><div class="row"><span class="badge' + (p.status === 'ON_SALE' ? ' ok' : '') + '">' +
            h(label(p.status)) + '</span>' + ui.link('관리', 'product-edit', { id: p.id }) + '</div></div>',
          emptyWith('아직 올린 상품이 없어요. 내 세트를 마켓에 올려 보세요.', ui.action('+ 상품 올리기', () => ui.go('product-edit'), true)),
        ))
      );
    if (tab === 'sales')
      return (
        head +
        (await page(
          '/seller/sales',
          (r) =>
            '<div class="list-row"><div><strong>' + h(r.productTitle) + '</strong><p class="muted">' +
            h(r.buyerNickname || '구매자') + ' · ' + date(r.createdAt) + ' · ' + h(label(r.status)) +
            '</p></div><div class="amount"><b>+' + money(r.net) + '</b><small>결제 ' + money(r.amount) + ' · 수수료 ' + money(r.fee) + '</small></div></div>',
          emptyWith('아직 판매 내역이 없어요. 상품이 팔리면 여기에 나타나요.'),
        ))
      );
    if (tab === 'ledger')
      return (
        head +
        (await page(
          '/seller/ledger',
          (r) =>
            '<div class="list-row"><div><strong>' + h(label(r.type)) + '</strong><p class="muted">' + date(r.createdAt) +
            '</p></div><div class="amount"><b>' + (r.amount > 0 ? '+' : '') + money(r.amount) + '</b><small>잔액 ' + money(r.balanceAfter) + '</small></div></div>',
          emptyWith('아직 수익 기록이 없어요.'),
        ))
      );
    if (tab === 'donations')
      return (
        head +
        (await page(
          '/donations/received',
          (r) =>
            '<div class="list-row"><div><strong>' + h(r.isAnonymous ? '익명' : r.from?.nickname || '익명') + '</strong><p>' +
            h(r.message || '') + '</p><p class="muted">' + date(r.createdAt) + '</p></div><div class="amount"><b>+' + money(r.amount) + '</b></div></div>',
          emptyWith('아직 받은 후원이 없어요.'),
        ))
      );
    // 정산
    return (
      head +
      panel(
        '<p>지금 신청할 수 있는 금액 <b>' + money(balance.availableAmount) + '</b> · 최소 신청 금액 ' + money(balance.minSettlementAmount) + '</p>' +
          ui.form(
            field('amount', '신청 금액(원)', 'number', balance.availableAmount >= balance.minSettlementAmount ? balance.availableAmount : '', { min: 1 }),
            async (data, form) => {
              await api('/seller/settlements', { method: 'POST', body: data, idempotencyKey: ui.key(form) });
              ui.notify('정산을 신청했어요. 관리자가 확인하면 처리돼요.');
              ui.go('creator', { tab });
            },
            '정산 신청',
          ),
      ) +
      '<h2 class="top">정산 신청 내역</h2>' +
      (await page(
        '/seller/settlements',
        (r) =>
          '<div class="list-row"><div><strong>' + money(r.amount) + '</strong><p class="muted">신청 ' + date(r.requestedAt) +
          (r.processedAt ? ' · 처리 ' + date(r.processedAt) : '') + '</p></div><span class="badge' + (r.status === 'PAID' ? ' ok' : '') + '">' + h(label(r.status)) + '</span></div>',
        emptyWith('아직 정산을 신청한 적이 없어요.'),
      ))
    );
  }
  return {
    security,
    settings,
    agreements,
    'discord-signup': discordSignup,
    notifications,
    wallet,
    subscription,
    creator,
  };
}
