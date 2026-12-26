const limit = 500;
let completed = 0;

setTimeout(() => console.log('timer: finally ran'), 0);

function anotherMicrotask() {
  completed += 1;
  if (completed < limit) {
    queueMicrotask(anotherMicrotask);
    return;
  }
  console.log(`microtasks: completed ${completed}`);
}

queueMicrotask(anotherMicrotask);
console.log('script: scheduled work');
