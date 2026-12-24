// Put in front of struct Label of plain_Label.asy by pekerja.js. The compiler in the browser has no
// TeX: a label becomes a box of the right size, filled with a color that is its number, and a line
// "@L number red green blue text" is written. gambar-tex.js puts the text that TikZJax set in its place.
// /*ISI*/ is replaced by the measured sizes: width, height, depth at 10pt.
string[] situs_teks={/*TEKS*/};
real[][] situs_ukur={/*UKUR*/};
int situs_nomor=0;
void situs_label(frame f, string s, transform T, pair S, pair align, pen p)
{
  string k=replace(s,'\n'," ");
  real q=fontsize(p)/10, w=5*length(k), t=7, d=2;
  for(int i=0; i < situs_teks.length; ++i)
    if(situs_teks[i] == k) {w=situs_ukur[i][0]; t=situs_ukur[i][1]; d=situs_ukur[i][2]; break;}
  w *= q;
  real h=(t+d)*q;
  // as drawLabel does: the point of the box in the direction of the alignment touches the position
  pair A=inverse(T)*align;
  real m=max(abs(A.x),abs(A.y));
  if(m > 0) A *= 0.5/m;
  A -= (0.5,0.5);
  A=(A.x*w,A.y*h);
  ++situs_nomor;
  fill(f,shift(S)*T*shift(A)*((0,0)--(w,0)--(w,h)--(0,h)--cycle),
       rgb(1,floor(situs_nomor/256)/255,(situs_nomor % 256)/255));
  real[] c=colors(rgb(p));
  while(c.length < 3) c.push(0);
  write('@L '+string(situs_nomor)+' '+string(c[0],4)+' '+string(c[1],4)+' '+string(c[2],4)+' '+k);
}
