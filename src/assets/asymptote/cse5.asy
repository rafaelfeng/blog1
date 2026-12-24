// The short names of cse5 that problem writers use most: D, MP, MC, IP, OP, CP, CR, CC, L, WP.
// Written for this site; the Asymptote in the browser does not come with one.
import olympiad;

pen pathpen=defaultpen, pointpen=defaultpen;
pathpen=black; pointpen=black;

path D(path g, pen p=pathpen, arrowbar arrow=None) {draw(g,p,arrow); return g;}
guide D(guide g, pen p=pathpen, arrowbar arrow=None) {draw(g,p,arrow); return g;}
path[] D(path[] g, pen p=pathpen) {draw(g,p); return g;}
pair D(pair A, pen p=pointpen) {dot(A,p); return A;}
pair MP(Label L, pair A, pair align=S, pen p=defaultpen) {label(L,A,align,p); return A;}
path MC(Label L, path g, real r=0.5, pair align=0, pen p=defaultpen) {
  if(align == 0) label(L,point(g,reltime(g,r)),-I*dir(g,reltime(g,r)),p);
  else label(L,point(g,reltime(g,r)),align,p);
  return g;
}
pair IP(path f, path g, int n=0) {
  pair[] z=intersectionpoints(f,g);
  if(z.length == 0) abort("IP: the paths do not meet");
  return z[min(n,z.length-1)];
}
pair OP(path f, path g) {
  pair[] z=intersectionpoints(f,g);
  if(z.length == 0) abort("OP: the paths do not meet");
  return z[z.length-1];
}
pair[] IPs(path f, path g) {return intersectionpoints(f,g);}
path CR(pair O, real r, real a=0, real b=360) {return b-a == 360 ? Circle(O,r) : Arc(O,r,a,b);}
path CP(pair O, pair P, real a=0, real b=360) {
  return b-a == 360 ? Circle(O,abs(P-O)) : Arc(O,abs(P-O),a+degrees(P-O),b+degrees(P-O));
}
path CC(pair A, pair B, pair C) {return circumcircle(A,B,C);}
path L(pair A, pair B, real a=0.6, real b=a) {return A-a*(B-A)--B+b*(B-A);}
pair WP(path g, real r=0.5) {return waypoint(g,r);}
