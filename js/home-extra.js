/* Показывает настоящие отзывы и фото, если владелец их добавил. */
fetch('api/site-content.php').then(function (r) { return r.json(); }).then(function (d) {
  var photos = document.getElementById('officePhotos');
  if (photos && d.photos && d.photos.length) {
    photos.querySelector('.gallery').innerHTML = d.photos.map(function (u) {
      return '<img src="' + esc(u) + '" alt="Офис и производство Бренд Медиа плюс в Берёзе" loading="lazy">';
    }).join('');
    photos.hidden = false;
  }
  var list = document.getElementById('reviewsList');
  if (list && d.reviews && d.reviews.length) {
    list.innerHTML = d.reviews.map(function (x) {
      return '<figure class="review"><blockquote>' + esc(x.text) + '</blockquote><figcaption>' + esc(x.name) +
        (x.date ? ' · ' + esc(x.date) : '') + '</figcaption></figure>';
    }).join('');
  }
}).catch(function () {});
