PORT ?= 4242

.PHONY: test solve stop

test:
	ctf docker test .

solve:
	python3 writeup/solve.py --connection-info localhost:$(PORT)

stop:
	ctf docker stop .
