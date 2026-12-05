# beat = (en, es, set, cam, cast, extra) ; cast item = [who, expr, L, R, x, z, opts]
def P(who, expr, x, z, L='hang', R='hang', **o): return [who, expr, L, R, x, z, o]
V = {
'eiffel': dict(title_en="The Man Who Sold the Eiffel Tower", title_es="El hombre que vendió la Torre Eiffel", beats=[
  ("In nineteen twenty-five, a con man sold the Eiffel Tower. Or so the story goes.", "En mil novecientos veinticinco, un estafador vendió la Torre Eiffel. O eso cuenta la historia.", 'N', 'up', [], {'ty': 13}),
  ("Victor Lustig had read that the tower was costing Paris a fortune to maintain.", "Victor Lustig había leído que mantener la torre le costaba a París una fortuna.", 'L', 'close', [P('lustig','smile',0,-4.0,'hip','point')], {}),
  ("So he posed as a government official, and invited scrap dealers to a luxury hotel.", "Así que se hizo pasar por funcionario del gobierno, e invitó a chatarreros a un hotel de lujo.", 'L', 'wide', [P('lustig','grin',0,-5.4,'hip','hip'), P('dealer','neutral',-2.2,-3.4), P('poisson','smile',2.0,-3.2), P('dealer','nervous',0.2,-2.4)], {'sfx': ['ting']}),
  ("He told them the tower would be sold for scrap, and that the deal must stay secret.", "Les dijo que la torre se vendería como chatarra, y que el trato debía ser secreto.", 'L', 'two', [P('lustig','stern',-0.8,-4.0,'cross','point'), P('poisson','shock',0.9,-3.8,'cheek','cheek')], {'sfx': ['thunk']}),
  ("One dealer, André Poisson, believed him, and paid.", "Uno de ellos, André Poisson, le creyó, y pagó.", 'L', 'close', [P('poisson','grin',0,-3.8,'hip','lift')], {'sfx': ['coins']}),
  ("Lustig took the money and left for Vienna before anyone noticed.", "Lustig se llevó el dinero y se fue a Viena antes de que nadie lo notara.", 'N', 'two', [P('lustig','grin',0,-3.4,'wave','hip',wave=1)], {'sfx': ['ting']}),
  ("Legend says he even tried it a second time. The tower is still standing.", "La leyenda dice que incluso lo intentó una segunda vez. La torre sigue en pie.", 'N', 'up', [], {'ty': 13, 'sfx': ['bell']}),
]),
'yamaguchi': dict(title_en="The Man Who Survived Two Atomic Bombs", title_es="El hombre que sobrevivió a dos bombas atómicas", beats=[
  ("Tsutomu Yamaguchi was either the unluckiest man alive, or the luckiest.", "Tsutomu Yamaguchi fue o el hombre con menos suerte del mundo, o el que más.", 'J', 'close', [P('yama','nervous',0,-3.0,'hang','hang')], {}),
  ("In August nineteen forty-five, he was in Hiroshima on a business trip for his company.", "En agosto de mil novecientos cuarenta y cinco, estaba en Hiroshima en un viaje de trabajo.", 'J', 'two', [P('yama','neutral',-0.8,-3.0,'hip','hang'), P('boss','stern',0.9,-3.2,'cross','cross')], {}),
  ("He survived the first atomic bomb, injured,", "Sobrevivió a la primera bomba atómica, herido,", 'H', 'wide', [P('yama','pained',0,-3.5,'cheek','hang')], {'flash': 1, 'ruins': 1, 'light': 'ash'}),
  ("and took a train home to Nagasaki.", "y tomó un tren de vuelta a Nagasaki.", 'R', 'two', [P('yama','pained',0,-2.6,'hang','hang')], {}),
  ("On August ninth, he was back at work, telling his boss what he had seen.", "El nueve de agosto ya estaba de nuevo en el trabajo, contándole a su jefe lo que había visto.", 'J', 'two', [P('yama','pained',-0.8,-3.0,'point','hang'), P('boss','shock',0.9,-3.2,'cheek','cheek')], {}),
  ("Then the second bomb fell on Nagasaki. Again, he survived.", "Entonces cayó la segunda bomba sobre Nagasaki. Y otra vez sobrevivió.", 'H', 'wide', [P('yama','shock',0,-3.5,'hang','hang')], {'flash': 1, 'ruins': 1, 'light': 'ash'}),
  ("He lived to ninety-three, and spent his later years speaking for peace.", "Vivió hasta los noventa y tres años, y dedicó sus últimos años a hablar a favor de la paz.", 'H', 'two', [P('yama','smile',0,-3.2,'hip','hang')], {}),
]),
'emu': dict(title_en="The Great Emu War", title_es="La guerra de los emús", beats=[
  ("In nineteen thirty-two, the Australian army went to war with birds.", "En mil novecientos treinta y dos, el ejército australiano fue a la guerra contra unos pájaros.", 'O', 'two', [P('major','stern',-0.8,-3.6,'cross','cross'), P('emu','smug',0.9,-3.6)], {}),
  ("Thousands of emus were trampling wheat fields in Western Australia, and the farmers asked for help.", "Miles de emús destrozaban los cultivos de trigo del oeste de Australia, y los granjeros pidieron ayuda.", 'O', 'wide', [P('farmer','pained',-2.3,-3.0,'point','hang'), P('emu','smug',0.2,-5.6), P('emu','neutral',2.0,-4.6), P('emu','smug',-0.9,-7.0), P('emu','neutral',3.2,-7.4)], {}),
  ("Soldiers arrived with two machine guns and ten thousand bullets.", "Llegaron soldados con dos ametralladoras y diez mil balas.", 'O', 'wide', [P('major','stern',-1.4,-4.0,'hip','point'), P('soldier','neutral',0.2,-4.2,'cross','cross'), P('soldier','stern',1.6,-4.0,'hang','hip')], {'sfx': ['thunk']}),
  ("But the emus split into small groups, and the soldiers could not catch them.", "Pero los emús se dividían en grupos pequeños, y los soldados no podían alcanzarlos.", 'O', 'wide', [P('soldier','shock',-2.0,-3.2,'cheek','point'), P('soldier','pained',-0.6,-3.6,'cheek','cheek'), P('emu','smug',1.2,-6.0,run=2.2), P('emu','smug',-1.8,-7.6,run=2.6), P('emu','smug',2.6,-8.4,run=2.0)], {'sfx': ['whoosh']}),
  ("They even mounted a gun on a truck, but the birds were faster.", "Hasta montaron una ametralladora en un camión, pero los pájaros eran más rápidos.", 'O', 'wide', [P('soldier','shock',2.2,-6.2,'point','hang'), P('emu','smug',-0.6,-5.6,run=2.0), P('emu','smug',-2.4,-7.2,run=2.4), P('emu','smug',0.8,-8.4,run=1.8)], {'sfx': ['thunk']}),
  ("After a few weeks the army left, and the press said the emus had won.", "A las pocas semanas el ejército se retiró, y la prensa dijo que habían ganado los emús.", 'O', 'two', [P('major','pained',-0.8,-3.6,'hip','hip'), P('emu','smug',0.9,-3.6)], {'sfx': ['ting']}),
]),
}
