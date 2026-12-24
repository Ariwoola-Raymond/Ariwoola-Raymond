/* =====================================================================
   The reading list, as the tests need it.

   readingPlan(content)    what the Reading section should show for a
                           content file. It restates the rules from
                           build.mjs on purpose, so a test compares the
                           page with the rules and not with the build's
                           own answer.
   longReadingList(content) a copy of the content with a long reading
                           list: the real books plus made-up placeholder
                           books. The real site may hold only a few
                           books; the "full collection" dialog needs
                           more than the shelf holds before it appears.
   ===================================================================== */
const SHELF_SIZE = 8;

function readingPlan(content) {
  const books = (content.reading && content.reading.books) || [];
  const featured = books.filter((b) => b.featured);
  const shelf = (featured.length ? featured : books).slice(0, SHELF_SIZE);
  const anyTopic = books.some((b) => b.topic);
  const topics = [];
  if (anyTopic) {
    books.forEach((b) => { if (b.topic && !topics.includes(b.topic)) topics.push(b.topic); });
    if (books.some((b) => !b.topic)) topics.push('More');
  }
  return {
    books,
    shelf,
    topics,
    more: books.length > shelf.length,
    shelfCovers: shelf.filter((b) => b.cover).length,
    allCovers: books.filter((b) => b.cover).length,
  };
}

function longReadingList(content) {
  const copy = JSON.parse(JSON.stringify(content));
  const topics = ['Behavior and decisions', 'Leadership and strategy', 'Technology and AI', 'Motivation and habits', 'Novels'];
  const longNote = 'A placeholder note that runs to two sentences, to show how a longer note sits beside a cover. It is here only to test the layout.';
  const shortNote = 'A placeholder line for a novel.';
  const books = copy.reading.books.map((b) => ({ ...b, featured: false }));
  const real = books.length;
  let n = 0;
  topics.forEach((topic) => {
    const howMany = topic === 'Novels' ? 8 : 6;
    for (let k = 0; k < howMany; k += 1) {
      n += 1;
      const num = String(n).padStart(2, '0');
      const book = {
        title: n % 7 === 0 ? `A Considerably Longer Sample Title, Number ${num}, for Checking How a Cover Wraps` : `Sample Book ${num}`,
        author: n % 5 === 0 ? 'A. Sample, B. Sample and C. Sample' : 'Sample Author',
        topic,
        line: topic === 'Novels' ? shortNote : longNote,
      };
      if (n % 3 !== 0) book.cover = 900000000 + n;          // two in three have a cover number; the rest only a drawn cover
      if (n % 4 === 0) book.isbn = '978000000' + String(n).padStart(4, '0');
      if (n % 4 === 1) book.ol = `OL9${String(n).padStart(4, '0')}W`;   // one in four links by work key instead of ISBN
      if (n === 11) delete book.line;                        // one book with no note
      books.push(book);
    }
  });
  books.push({ title: 'Sample Book With No Topic', author: 'Sample Author', line: longNote });   // lands in the "More" group
  // Eight featured books, out of list order on purpose: featured is a flag, not a position.
  [0, 2, Math.min(5, real - 1), real + 1, real + 7, real + 13, real + 20, real + 27].forEach((i) => { books[i].featured = true; });
  copy.reading.books = books;
  return copy;
}

module.exports = { SHELF_SIZE, readingPlan, longReadingList };
