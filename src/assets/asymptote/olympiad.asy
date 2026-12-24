// Helpers for olympiad geometry with the names that problem writers know from the package of the
// same name. Written for this site; the Asymptote in the browser does not come with one.
import graph;
import math;

real markscalefactor=0.03;

pair waypoint(path g, real r) {return point(g,reltime(g,r));}
pair foot(pair P, pair A, pair B) {
  pair u=unit(B-A);
  return A+dot(P-A,u)*u;
}
pair centroid(pair A, pair B, pair C) {return (A+B+C)/3;}
pair circumcenter(pair A, pair B, pair C) {
  pair M=(A+B)/2, N=(B+C)/2;
  return extension(M,M+I*(B-A),N,N+I*(C-B));
}
real circumradius(pair A, pair B, pair C) {return abs(circumcenter(A,B,C)-A);}
guide circumcircle(pair A, pair B, pair C) {return Circle(circumcenter(A,B,C),circumradius(A,B,C));}
pair orthocenter(pair A, pair B, pair C) {return extension(A,foot(A,B,C),B,foot(B,C,A));}
pair incenter(pair A, pair B, pair C) {
  real a=abs(B-C), b=abs(C-A), c=abs(A-B);
  return (a*A+b*B+c*C)/(a+b+c);
}
real inradius(pair A, pair B, pair C) {
  pair P=incenter(A,B,C);
  return abs(P-foot(P,A,B));
}
guide incircle(pair A, pair B, pair C) {return Circle(incenter(A,B,C),inradius(A,B,C));}
// the excircle on the side of BC
pair excenter(pair A, pair B, pair C) {
  real a=abs(B-C), b=abs(C-A), c=abs(A-B);
  return (-a*A+b*B+c*C)/(-a+b+c);
}
real exradius(pair A, pair B, pair C) {
  pair P=excenter(A,B,C);
  return abs(P-foot(P,B,C));
}
guide excircle(pair A, pair B, pair C) {return Circle(excenter(A,B,C),exradius(A,B,C));}
// a point on the perpendicular bisector of AB, or on the bisector of the angle ABC
pair bisectorpoint(pair A, pair B) {return (A+B)/2+I*(B-A)/2;}
pair bisectorpoint(pair A, pair B, pair C) {return B+unit(unit(A-B)+unit(C-B));}
pair tangent(pair P, pair O, real r, int n=1) {
  real d=abs(P-O);
  if(d <= r) return P;
  real a=aCos(r/d);
  return O+r*unit(rotate(n == 1 ? a : -a)*(P-O));
}
bool cyclic(pair A, pair B, pair C, pair D) {
  return abs(circumradius(A,B,C)-abs(circumcenter(A,B,C)-D)) < 1e-5*(1+abs(A-B));
}
bool collinear(pair A, pair B, pair C) {return abs(cross(B-A,C-A)) < 1e-5*(1+abs(B-A)*abs(C-A));}
bool concurrent(pair A, pair B, pair C, pair D, pair E, pair F) {
  return collinear(extension(A,B,C,D),E,F);
}

path rightanglemark(pair A, pair B, pair C, real s=8) {
  real k=s*markscalefactor;
  pair P=k*unit(A-B), Q=k*unit(C-B);
  return B+P--B+P+Q--B+Q--B--cycle;
}
// arcs around B from BA to BC, counterclockwise, one for each radius
path anglemark(pair A, pair B, pair C, real t=8 ... real[] s) {
  pair u=unit(A-B), v=unit(C-B);
  path busur(real r) {return arc(B,B+r*markscalefactor*u,B+r*markscalefactor*v);}
  path g=busur(t);
  for(int i=0; i < s.length; ++i) g=g--(i % 2 == 0 ? reverse(busur(s[i])) : busur(s[i]));
  return s.length == 0 ? g--B--cycle : g;
}
// n small strokes across a path, to mark equal lengths
picture pathticks(path g, int n=1, real r=0.5, real spacing=6, real s=8, pen p=currentpen) {
  picture pic;
  real l=arclength(g), jarak=spacing*markscalefactor, panjang=s*markscalefactor;
  for(int i=0; i < n; ++i) {
    real t=arctime(g,r*l+(i-(n-1)/2)*jarak);
    pair z=point(g,t), d=panjang/2*I*dir(g,t);
    draw(pic,z-d--z+d,p);
  }
  return pic;
}
