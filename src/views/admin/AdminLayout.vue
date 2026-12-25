<template>
  <div class="page-head" style="margin-bottom: 14px">
    <div>
      <span class="page-kicker">کنترل سراسری سامانه</span>
      <h1>پنل مدیریت</h1>
    </div>
  </div>

  <nav class="tabs" aria-label="بخش‌های مدیریت">
    <RouterLink to="/admin" exact-active-class="router-link-active">نمای کلی پلتفرم</RouterLink>
    <RouterLink to="/admin/shops">آرایشگاه‌ها و مالکان</RouterLink>
    <RouterLink to="/admin/services">کاتالوگ خدمات</RouterLink>
    <RouterLink to="/admin/users">کاربران و نقش‌ها</RouterLink>
    <RouterLink to="/admin/reports">گزارش مالی</RouterLink>
    <RouterLink to="/admin/audit-logs">لاگ‌های ممیزی</RouterLink>
  </nav>

  <RouterView />
</template>
